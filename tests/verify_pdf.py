"""Contrôle indépendant des livrables générés avec npm test."""
from pathlib import Path
import pymupdf as pdf

mm = 25.4 / 72
files = sorted(Path("output/pdf").glob("*.pdf"))
assert len(files) == 4
for path in files:
    doc = pdf.open(path)
    assert len(doc) == 1
    page = doc[0]
    expected = (200, 103) if "personnalise" in path.name else (297, 210)
    assert abs(page.rect.width * mm - expected[0]) < 0.001
    assert abs(page.rect.height * mm - expected[1]) < 0.001
    assert not page.get_images()
    assert all(doc.extract_font(font[0])[3] for font in page.get_fonts())
    text = page.get_text()
    assert "HATIM" in text and "#875,910.50#" in text
    if path.name.startswith("calibration"):
        assert "TEST" in text and "Entrée" in text
        assert any(abs(line["rect"].width * mm - 100) < 0.001 for line in page.get_drawings())
    else:
        assert not page.get_drawings()
        assert "TEST" not in text and "HAUT" not in text
    if "effet" in path.name:
        assert "MILLE NEUF CENT DIX\nDIRHAMS ET 50 CENTIMES" in text
        for word, x, y in [("HATIM",226,82),("VENTE",201,98),("CASABLANCA",185,91),
                           ("13/04/2026",221,91),("19/12/2026",267,62),("#875,910.50#",267,71)]:
            box = page.search_for(word)[0]
            assert abs((box.x0+box.x1)*mm/2-x)<2.5 and abs((box.y0+box.y1)*mm/2-y)<2.5,word
    print(path.name,expected)
    doc.close()
