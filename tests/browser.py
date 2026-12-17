"""Smoke test against dist only, with synthetic API data and no outgoing requests."""
import mimetypes
from pathlib import Path
from urllib.parse import urlparse, unquote
from playwright.sync_api import sync_playwright
import pymupdf as pdf


user = dict(id=1,name="Compte de test",role="Administrateur",status="Actif",email="test@example.invalid")
account = dict(id="a",bankName="Attijariwafa Bank",rib="000000",totals=dict(paid=0,nonPaid=0,cancelled=0))
check = dict(id="abc",type="Effet",bankAccountId="a",number="TEST-01",amount=875910.50,partnerName="HATIM",emissionDate="2026-04-13",dueDate="2026-12-19",status="En Circulation")
requests=[]
def intercept(route):
    url = urlparse(route.request.url)
    path = unquote(url.path)
    if path.startswith("/api/"):
        if route.request.method=="POST":
            requests.append(path)
        payload = {"/api/auth/me":user,"/api/bank-accounts":[account],"/api/users":[user],"/api/checks":[check]}.get(path,[])
        return route.fulfill(json=payload,headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"GET, POST, OPTIONS"})
    if url.hostname != "localhost":
        return route.abort()
    file=Path("dist",path.lstrip("/") if path!="/impression" else "index.html")
    if file.is_file():
        return route.fulfill(path=file,content_type="application/javascript" if path.endswith(".js") else mimetypes.guess_type(str(file))[0] or "application/octet-stream")
    route.abort()

out=Path("output")
with sync_playwright() as playwright:
    brave=Path.home()/"AppData/Local/BraveSoftware/Brave-Browser/Application/brave.exe"
    for channel in ["chrome","msedge"]+(["brave"] if brave.exists() else []):
        print(channel,"launch",flush=True)
        browser=playwright.chromium.launch(**({"executable_path":str(brave)} if channel=="brave" else {"channel":channel}),headless=True,timeout=25000)
        page=browser.new_page(viewport={"width":1500,"height":1120})
        page.set_default_timeout(10000)
        page.on("pageerror",lambda e:print(ascii(str(e))))
        page.route("**/*",intercept)
        page.add_init_script("localStorage.gadimat_token='fixture';localStorage.gadimat_tour_seen='true';localStorage.printData=JSON.stringify({payee:'STALE'});")
        page.goto("http://localhost:4173/impression?check=abc")
        page.get_by_label("Cause",exact=True).fill("VENTE")
        page.get_by_label("Lieu de création").fill("CASABLANCA")
        page.locator("svg[aria-label='Aperçu en millimètres'] text").first.wait_for()
        assert page.get_by_label("Bénéficiaire",exact=True).input_value()=="HATIM"
        def click(label):
            page.get_by_role("button",name=label,exact=True).click()
        if channel=="chrome":
            page.screenshot(path=out/"impression.png")
            page.locator(".canvas").screenshot(path=out/"effet.png")
        for scale in [.8,1,1.25,1.5]:
            page.evaluate("(v)=>document.documentElement.style.zoom=v",scale)
            with page.expect_download() as download:
                click("Télécharger PDF")
            doc=pdf.open(stream=Path(download.value.path()).read_bytes(),filetype="pdf")
            assert len(doc)==1 and abs(doc[0].rect.width*25.4/72-297)<.001
            assert "HATIM" in doc[0].get_text() and "TEST" not in doc[0].get_text()
            rect=doc[0].search_for("HATIM")[0]
            if scale==.8:
                ref=rect
            assert rect==ref
            doc.close()
        page.evaluate("document.documentElement.style.zoom=1")
        click("Feuille d’impression")
        click("Modèles et positions")
        page.get_by_label("Grille",exact=True).check()
        if channel=="chrome":
            page.screenshot(path=out/"editeur.png")
        click("Calibration imprimante")
        if channel=="chrome":
            page.screenshot(path=out/"calibration.png")
        click("Impression")
        page.on("dialog",lambda d:d.accept())
        click("Imprimer")
        page.get_by_role("dialog",name="Document PDF").wait_for()
        click("Annuler")
        page.get_by_role("dialog",name="Document PDF").wait_for(state="hidden")
        assert requests[-2]=="/api/print/jobs" and requests[-1].endswith("/cancel")
        click("Réinitialiser le formulaire")
        assert page.get_by_label("Bénéficiaire",exact=True).input_value()==""
        print(channel,"OK",flush=True)
        browser.close()
