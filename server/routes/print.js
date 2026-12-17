const router = require("express").Router();
const { z } = require("zod");
const { randomUUID } = require("node:crypto");
const db = require("../db");
const role = require("../middleware/rbac");
const { validate } = require("../validation");
const admin = role("Administrateur");
const fail = (message) => {
  throw Object.assign(new Error(message), { conflict: true });
};
const route = (fn) => async (req, res) => {
  try {
    res.json(await fn(req, res));
  } catch (e) {
    res.status(e.conflict || e.code === "23505" ? 409 : 500).json({
      error: e.conflict
        ? e.message
        : e.code === "23505"
          ? "Version déjà enregistrée, rechargez la page."
          : "Opération d’impression impossible.",
    });
  }
};
async function transaction(fn) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
router.use(
  async (req, res, next) => {
    try {
      const { rows } = await db.query(
        "SELECT role FROM users WHERE id=$1 AND status='Actif'",
        [req.user.id],
      );
      if (!rows.length) return res.sendStatus(403);
      req.user.role = rows[0].role;
      next();
    } catch {
      return res.sendStatus(503);
    }
  },
  role("Administrateur", "Utilisateur"),
);
const bankNames = {
  awb: ["attijariwafabank", "awb", "attijariwafa"],
  bp: ["banquepopulaire", "bp"],
  boa: ["bankofafrica", "bmce", "boa"],
  bmci: ["bmci"],
  cih: ["cihbank", "cih"],
  cam: ["creditagricoledumaroc", "creditagricole"],
  cdm: ["creditdumaroc", "creditmaroc"],
  sg: ["societegenerale", "societegeneralemaroc"],
  barid: ["albaridbank", "baridbank"],
};
const bank = z.enum(Object.keys(bankNames)),
  kind = z.enum(["CHEQUE", "EFFET"]),
  id = z.string().trim().min(1).max(50);
const text = z.string().trim().min(1).max(100),
  num = z.number().min(-1000).max(1000),
  dim = num.min(0.1),
  index = z.int().min(0).max(2),
  rotation = z.literal([0, 90, 180, 270]);
const config = {
  id: id.regex(/^[a-zA-Z0-9_-]+$/),
  version: z.int().nonnegative(),
  name: text,
  w: dim.min(50),
  h: dim.min(30),
};
const field = z
  .object({
    id: z.enum([
      "amountNumbers",
      "amountLetters",
      "payee",
      "date",
      "place",
      "cause",
      "dueDate",
      "cross",
    ]),
    x: num,
    y: num,
    w: dim,
    h: dim,
    size: dim.min(6).max(60),
    min: dim.min(6),
    bold: z.boolean(),
    align: index,
    vertical: index,
    rotation,
    leading: dim,
    lines: z.int().min(1).max(10),
    visible: z.boolean(),
    locked: z.boolean(),
  })
  .refine((f) => f.min <= f.size);
const template = z
  .object({
    ...config,
    bank,
    kind,
    fields: z.array(field).max(8),
    band: dim.min(5),
    crop: z.array(num.min(0).max(45)).length(4),
    verified: z.boolean(),
    format: z.enum(["US", "FR", "plain", "DH"]),
    digits: z.boolean(),
  })
  .refine((t) => {
    const expected = [
      "amountNumbers",
      "amountLetters",
      "payee",
      "place",
      "date",
      ...(t.kind === "CHEQUE" ? ["cross"] : ["cause", "dueDate"]),
    ];
    return (
      t.band < t.h &&
      expected.length === t.fields.length &&
      expected.every((k) => t.fields.some((f) => f.id === k))
    );
  });
const margin = num.min(0);
const profile = z
  .object({
    ...config,
    mode: z.enum(["A4", "custom"]),
    model: z.string().max(100),
    rotation,
    alignment: z.int().min(0).max(9),
    x: num,
    y: num,
    dx: num,
    dy: num,
    left: margin,
    right: margin,
    top: margin,
    bottom: margin,
    minWidth: margin,
    minHeight: margin,
    tray: z.string().max(100),
    feed: text,
    face: text,
    active: z.boolean(),
    binding: z.string().max(150),
    calibrate: z.boolean().optional(),
  })
  .refine((p) => p.mode !== "A4" || (p.w === 297 && p.h === 210));
for (const [category, schema] of Object.entries({
  templates: template,
  profiles: profile,
})) {
  router.get(
    "/" + category,
    route(async () =>
      (
        await db.query(
          "SELECT DISTINCT ON(id) config FROM print_versions WHERE category=$1 ORDER BY id,version DESC",
          [category],
        )
      ).rows.map((r) => r.config),
    ),
  );
  router.get(
    "/" + category + "/:id/versions",
    admin,
    route(async (req) =>
      (
        await db.query(
          "SELECT config FROM print_versions WHERE category=$1 AND id=$2 ORDER BY version DESC",
          [category, req.params.id],
        )
      ).rows.map((r) => r.config),
    ),
  );
  router.post(
    "/" + category,
    admin,
    validate(schema),
    route(async (req) => {
      const data = req.body;
      const prev = (
        await db.query(
          "SELECT config FROM print_versions WHERE category=$1 AND id=$2 ORDER BY version DESC LIMIT 1",
          [category, data.id],
        )
      ).rows[0]?.config;
      if (
        (prev?.version ?? 0) !== data.version ||
        (prev && (prev.bank !== data.bank || prev.kind !== data.kind))
      )
        fail("Conflit de version, rechargez les réglages.");
      if (
        category === "templates" &&
        data.id !== data.bank + "-" + data.kind &&
        !z.uuid().safeParse(data.id).success
      )
        fail("Identifiant du modèle incompatible.");
      if (category === "profiles") {
        if (
          data.calibrate &&
          (!data.tray.trim() ||
            !data.model.trim() ||
            !data.binding ||
            [data.feed, data.face].includes("À vérifier"))
        )
          fail("Précisez le modèle, le bac, le sens et la face.");
        data.validated = data.calibrate ? new Date().toISOString() : "";
        data.validatedBy = data.calibrate ? req.user.id : 0;
        delete data.calibrate;
      }
      data.version++;
      await db.query(
        "INSERT INTO print_versions(category,id,version,config,author) VALUES($1,$2,$3,$4,$5)",
        [category, data.id, data.version, JSON.stringify(data), req.user.id],
      );
      return data;
    }),
  );
}
const meta = z.object({
  id: z.uuid(),
  bank,
  kind,
  template: id,
  version: z.int().nonnegative(),
  profile: text,
  profileId: id,
  profileVersion: z.int().nonnegative(),
  reason: z.string().max(250).default(""),
});
const details = z.object({
  source: z.enum(["check", "instance", "new"]),
  sourceId: id.nullable(),
  account: id,
  number: z.string().trim().max(50),
  payee: z.string().trim().min(1).max(200),
  partnerId: id.nullable(),
  date: z.iso.date(),
  dueDate: z.iso.date(),
  amount: z
    .string()
    .regex(/^\d{1,13}\.\d{2}$/)
    .refine((v) => Number(v) > 0),
  facture: z.string().max(100),
  cause: z.string().max(100),
});
const realJob = meta
  .extend(details.shape)
  .refine(
    (d) =>
      (d.source === "new" ? d.number && !d.sourceId : d.sourceId) &&
      (d.kind === "CHEQUE"
        ? d.date === d.dueDate
        : d.dueDate >= d.date && d.cause.trim()),
  );
const job = z.union([meta.extend({ source: z.literal("test") }), realJob]);
async function verify(c, d, preparing = false) {
  // Recheck on output. A later configuration edit cannot invalidate an already printed job.
  if (preparing) {
    const saved = (
      await c.query(
        "SELECT DISTINCT ON(category) category,config FROM print_versions WHERE (category='templates' AND id=$1) OR (category='profiles' AND id=$2) ORDER BY category,version DESC",
        [d.template, d.profileId],
      )
    ).rows;
    const t = saved.find((r) => r.category === "templates")?.config;
    const p = saved.find((r) => r.category === "profiles")?.config;
    if (
      t
        ? t.bank !== d.bank || t.kind !== d.kind || t.version !== d.version
        : d.template !== d.bank + "-" + d.kind || d.version !== 0
    )
      fail("Modèle modifié ou invalide. Rechargez les réglages.");
    if (
      p
        ? !p.active || p.version !== d.profileVersion || p.name !== d.profile
        : d.profileId !== "standard" ||
          d.profileVersion !== 0 ||
          d.profile !== "Standard A4 – Paysage"
    )
      fail("Profil désactivé ou modifié. Rechargez les réglages.");
  }
  if (d.kind === "EFFET" && d.bank === "barid")
    fail("Fond de l’effet Al Barid à remplacer.");
  const type = d.kind === "EFFET" ? "Effet" : "Chèque";
  const account = (
    await c.query("SELECT bank_name FROM bank_accounts WHERE id=$1 FOR SHARE", [
      d.account,
    ])
  ).rows[0];
  if (
    !account ||
    !bankNames[d.bank].includes(
      account.bank_name
        .normalize("NFD")
        .toLowerCase()
        .replace(/[^a-z]/g, ""),
    )
  )
    fail("Compte incompatible avec la banque.");
  if (
    d.partnerId &&
    !(
      await c.query(
        "SELECT 1 FROM partners WHERE id::text=$1 AND name=$2 FOR SHARE",
        [d.partnerId, d.payee],
      )
    ).rows.length
  )
    fail("Partenaire invalide.");
  if (d.source === "check") {
    if (
      !(
        await c.query(
          "SELECT 1 FROM checks WHERE id=$1 AND bank_account_id=$2 AND number=$3 AND type=$4 AND partner_name=$5 AND amount=$6 AND emission_date=$7 AND ($4='Chèque' OR due_date=$8) FOR SHARE",
          [
            d.sourceId,
            d.account,
            d.number,
            type,
            d.payee,
            d.amount,
            d.date,
            d.dueDate,
          ],
        )
      ).rows.length
    )
      fail("Document modifié ou introuvable.");
  } else if (d.source === "instance") {
    if (
      !(
        await c.query(
          "SELECT 1 FROM instances WHERE id::text=$1 AND partner_name=$2 AND amount=$3 AND mdp <> 'Virement' AND (mdp NOT IN ('Chèque','Effet') OR mdp=$4) FOR SHARE",
          [d.sourceId, d.payee, d.amount, type],
        )
      ).rows.length
    )
      fail("Instance modifiée ou introuvable.");
  } else {
    await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      JSON.stringify([d.account, type, d.number]),
    ]);
    if (
      (
        await c.query(
          "SELECT 1 FROM checks WHERE bank_account_id=$1 AND type=$2 AND number=$3",
          [d.account, type, d.number],
        )
      ).rows.length
    )
      fail("Numéro déjà utilisé. Réimprimez depuis le document existant.");
  }
  return type;
}
router.post(
  "/authorize",
  validate(realJob),
  route((req) =>
    transaction(async (c) => {
      await verify(c, req.body, true);
      return { ok: true };
    }),
  ),
);
router.post(
  "/jobs",
  validate(job),
  route((req) =>
    transaction(async (c) => {
      const d = req.body,
        test = d.source === "test";
      if (!test) await verify(c, d, true);
      await c.query(
        "INSERT INTO print_jobs(id,owner_id,status,bank,kind,reference,profile,template,version,source,source_id,reason,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)",
        [
          d.id,
          req.user.id,
          test ? "TEST" : "PRINT_REQUESTED",
          d.bank,
          d.kind,
          test ? "TEST" : d.number || d.facture || d.sourceId,
          d.profile,
          d.template,
          d.version,
          d.source,
          d.sourceId || null,
          d.reason,
          test ? null : JSON.stringify(d),
        ],
      );
      return { id: d.id };
    }),
  ),
);
for (const action of ["confirm", "cancel", "retry"]) {
  router.post(
    "/jobs/:id/" + action,
    route((req) =>
      transaction(async (c) => {
        if (!z.uuid().safeParse(req.params.id).success)
          fail("Identifiant incorrect.");
        const params = [req.params.id, req.user.id];
        const row = (
          await c.query(
            "SELECT status,payload FROM print_jobs WHERE id=$1 AND owner_id=$2 FOR UPDATE",
            params,
          )
        ).rows[0];
        if (!row) fail("Demande introuvable.");
        const status = {
          confirm: "CONFIRMED",
          cancel: "CANCELLED",
          retry: "PRINT_REQUESTED",
        }[action];
        if (row.status !== "PRINT_REQUESTED") {
          if (row.status === status) return { status };
          fail("Demande déjà clôturée.");
        }
        if (action === "retry") {
          await c.query(
            "UPDATE print_jobs SET attempts=attempts+1,updated_at=now() WHERE id=$1 AND owner_id=$2",
            params,
          );
          return { status };
        }
        const d = row.payload;
        if (action === "confirm") {
          const type = await verify(c, d);
          if (d.source === "new") {
            const checkId = "ch_" + randomUUID();
            await c.query(
              "INSERT INTO checks(id,bank_account_id,type,number,partner_id,partner_name,emission_date,due_date,amount,status,note,facture) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,CASE WHEN $8::date<CURRENT_DATE THEN 'En Retard' ELSE 'En Circulation' END,$10,$11)",
              [
                checkId,
                d.account,
                type,
                d.number,
                d.partnerId,
                d.payee,
                d.date,
                d.dueDate,
                d.amount,
                "Reçu",
                d.facture,
              ],
            );
            if (d.kind === "EFFET")
              await c.query(
                "INSERT INTO instances(date,facture,partner_id,partner_name,amount,payment_delay,convention,mdp,observation) VALUES($1,$2,$3,$4,$5,'-','-',$6,$7)",
                [
                  d.date,
                  d.facture || d.cause,
                  d.partnerId,
                  d.payee,
                  d.amount,
                  type,
                  "Généré via impression confirmée",
                ],
              );
            d.sourceId = checkId;
          }
        }
        await c.query(
          "UPDATE print_jobs SET status=$3,payload=NULL,source_id=$4,updated_at=now() WHERE id=$1 AND owner_id=$2",
          [...params, status, d.sourceId],
        );
        return { status };
      }),
    ),
  );
}
router.get(
  "/history",
  admin,
  route(async (req) => {
    const valid = z.object({
      from: z.iso.datetime().optional(),
      until: z.iso.datetime().optional(),
      bank: bank.optional(),
      kind: kind.optional(),
      user: z
        .string()
        .regex(/^\d{1,9}$/)
        .optional(),
      status: z
        .enum(["PRINT_REQUESTED", "TEST", "CANCELLED", "CONFIRMED"])
        .optional(),
    });
    if (
      !valid.safeParse(
        Object.fromEntries(
          Object.entries(req.query).filter(([, v]) => v !== ""),
        ),
      ).success
    )
      fail("Filtres incorrects.");
    const filters = [],
      args = [];
    for (const [key, expr] of Object.entries({
      from: "j.created_at >=",
      until: "j.created_at <",
      bank: "bank =",
      kind: "kind =",
      user: "owner_id =",
      status: "j.status =",
    })) {
      const value = req.query[key];
      if (typeof value === "string" && value) {
        args.push(value);
        filters.push(expr + " $" + args.length);
      }
    }
    return (
      await db.query(
        "SELECT j.created_at,u.name,bank,kind,reference,profile,template,version,j.status,attempts,source,reason FROM print_jobs j LEFT JOIN users u ON u.id=owner_id " +
          (filters.length ? "WHERE " + filters.join(" AND ") : "") +
          " ORDER BY j.created_at DESC LIMIT 500",
        args,
      )
    ).rows;
  }),
);
module.exports = router;
