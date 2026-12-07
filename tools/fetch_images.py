"""Wikimedia Commons'dan erkin litsenziyali rasm variantlarini yuklaydi."""
import json, subprocess, sys, urllib.parse, re, html
from pathlib import Path
RAW = Path(__file__).parent / "raw"
UA = "PharmacyDemoImageFetcher/1.0 (educational project)"
Q = {
 "p01":"paracetamol tablets blister","p02":"paracetamol syrup","p03":"ibuprofen tablets","p04":"ibuprofen suspension",
 "p05":"drotaverine tablets","p06":"nasal spray saline","p07":"throat lozenges","p08":"cough syrup bottle",
 "p09":"amoxicillin capsules","p10":"vitamin D drops","p11":"gummy vitamins","p12":"multivitamin tablets",
 "p13":"multivitamin bottle","p14":"prenatal vitamins","p15":"vitamin supplement bottle","p16":"saw palmetto capsules",
 "p17":"vitamin pills bottle","p18":"calcium tablets","p19":"fish oil capsules","p20":"digital blood pressure monitor",
 "p21":"digital thermometer","p22":"blood glucose meter","p23":"nebulizer machine","p24":"diaper rash cream",
 "p25":"simethicone drops","p26":"teething gel","p27":"intimate hygiene gel","p28":"aftershave balm",
 "p29":"acne gel tube","p30":"sunscreen tube","p31":"cetirizine tablets","p32":"antihistamine syrup",
 "p33":"antacid suspension","p34":"probiotic capsules","p35":"oral rehydration salts","p36":"amlodipine tablets",
 "p37":"magnesium tablets","p38":"eye drops bottle",
}
only = sys.argv[1:]  # ixtiyoriy: "p05=yangi so'rov"
overrides = dict(a.split("=",1) for a in only)
todo = overrides or Q
meta_path = RAW / "candidates.json"
meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
def strip(s): return html.unescape(re.sub("<[^>]+>","",s or "")).strip()
for pid, q in todo.items():
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action":"query","format":"json","generator":"search","gsrsearch":f"{q} filetype:bitmap",
        "gsrnamespace":6,"gsrlimit":10,"prop":"imageinfo","iiprop":"url|extmetadata|mime","iiurlwidth":960})
    if not overrides and meta.get(pid,{}).get("candidates"): continue
    import time
    for attempt in range(5):
        raw = subprocess.run(["curl","-s","-m","20","-A",UA,url],capture_output=True,text=True).stdout
        try: data = json.loads(raw); break
        except json.JSONDecodeError: time.sleep(5 * (attempt + 1))
    else:
        print(pid, "xato: javob yo'q"); continue
    time.sleep(1.5)
    pages = sorted(data.get("query",{}).get("pages",{}).values(), key=lambda p:p.get("index",99))
    cands = []
    for p in pages:
        ii = (p.get("imageinfo") or [{}])[0]
        if ii.get("mime") not in ("image/jpeg","image/png"): continue
        em = ii.get("extmetadata",{})
        lic = strip(em.get("LicenseShortName",{}).get("value"))
        if not re.search(r"CC|Public domain|PD", lic, re.I): continue
        cands.append({"title":p["title"],"thumb":(ii.get("thumburl") or ii["url"]).split("?")[0],"orig":ii["url"],"page":ii.get("descriptionurl"),
                      "license":lic,"artist":strip(em.get("Artist",{}).get("value"))[:120]})
        if len(cands) == 4: break
    for i,c in enumerate(cands):
        out = RAW / f"{pid}_{i}.img"
        for attempt in range(4):
            subprocess.run(["curl","-s","-L","-m","40","-A",UA,"-o",str(out),c["thumb"]])
            head = out.read_bytes()[:8]
            if head[:3] == b"\xff\xd8\xff" or head == b"\x89PNG\r\n\x1a\n": break
            time.sleep(8 * (attempt + 1))
        time.sleep(2)
    for old in RAW.glob(f"{pid}_*.img"):
        if int(old.stem.split("_")[1]) >= len(cands): old.unlink()
    meta[pid] = {"query":q,"candidates":cands}
    print(pid, q, "->", len(cands), flush=True)
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=1))
meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=1))
