"""Build the browser preview for assets (scenes + catalog), embedding PNGs as base64."""
import json, base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT.parent / "dist/preview-aset.html"
cat = json.loads((ROOT / "catalog.json").read_text())
b64 = lambda p: "data:image/png;base64," + base64.b64encode((ROOT / p).read_bytes()).decode()
assets = {e["name"]: {"src": b64(e["sheet"]), "w": e["width"], "h": e["height"], "f": e["frames"], "scale": e.get("scale", 1)} for e in cat}

groups = [
    ("Latar tempat acara", "backgrounds"),
    ("Karakter pengantin, tamu, kru & hewan pendamping", "characters"),
    ("Properti & bangunan venue", "props"),
    ("Tile peta", "tiles"),
    ("UI: ikon, emote, partikel & bingkai dialog", "ui"),
]
cards = ""
for title, c in groups:
    items = [e for e in cat if e["category"] == c]
    cards += f'<h2>{title} <small>{len(items)} aset</small></h2><div class="grid">'
    for e in items:
        big = "big" if e["width"] / e.get("scale", 1) > 60 else ""
        cards += (f'<div class="card {big}"><div class="chk"><canvas class="anim" data-n="{e["name"]}"></canvas></div>'
                  f'<b>{e["name"]}</b><span>{e["desc"]}</span>'
                  f'<i>{e["width"]}×{e["height"]} · {e["frames"]}f · .png .aseprite{" _sheet.json" if e["frames"] > 1 else ""}</i></div>')
    cards += "</div>"

html = """<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Momently — Aset Pixel Art</title>
<link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Plus+Jakarta+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0;padding:0}body{background:#141722;color:#eef1f7;font-family:'Plus Jakarta Sans',sans-serif;padding:20px}
.wrap{max-width:1200px;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap;margin-bottom:18px}
h1{font-family:'Press Start 2P',monospace;font-size:13px;color:#f3c969;line-height:1.6}
header p{font-size:13px;color:#a9b1c6;max-width:640px;margin-top:6px}
.stage{display:grid;grid-template-columns:minmax(0,auto) minmax(0,1fr);gap:24px;background:#1b1f2e;border:1px solid #2c3247;border-radius:16px;padding:18px;margin-bottom:28px}
@media(max-width:860px){.stage{grid-template-columns:minmax(0,1fr)}}
.screen{width:492px;max-width:100%;aspect-ratio:240/320;border:6px solid #0c0e15;border-radius:14px;overflow:hidden;background:#000}
.screen canvas{width:100%;height:100%;image-rendering:pixelated;display:block}
.tabs button{font-family:'Press Start 2P',monospace;font-size:9px;background:#262c40;color:#dfe4f0;border:2px solid #3a4260;border-radius:8px;padding:9px 12px;margin:0 6px 8px 0;cursor:pointer}
.tabs button.on{background:#f3c969;color:#1a1a1a;border-color:#fff}
.note{font-size:13px;color:#c3c9d8;line-height:1.65;margin-top:8px}.note code{color:#f3c969}
h2{font-family:'Press Start 2P',monospace;font-size:10px;color:#f3c969;margin:26px 0 12px;border-bottom:1px solid #2c3247;padding-bottom:8px}
h2 small{font-family:'Plus Jakarta Sans';font-size:12px;color:#8b93aa;margin-left:8px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,228px),1fr));gap:12px}
.card{background:#1b1f2e;border:1px solid #2c3247;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:4px}
.card.big{grid-column:span 2}
@media(max-width:520px){.card.big{grid-column:span 1}}
.chk{height:224px;border-radius:8px;display:flex;align-items:center;justify-content:center;margin-bottom:6px;
background:#2a2f42 repeating-conic-gradient(#232838 0 25%,transparent 0 50%) 0 0/16px 16px}
.big .chk{height:auto;min-height:224px}
.chk canvas{display:block;image-rendering:pixelated;max-width:100%;height:auto;max-height:100%;object-fit:contain}
.card b{font-family:monospace;font-size:12px}.card span{font-size:11.5px;color:#a9b1c6;line-height:1.4}.card i{font-size:10.5px;color:#6f7893;font-style:normal;font-family:monospace}
</style></head><body><div class="wrap">
<header><div><h1>MOMENTLY · ASET PIXEL ART</h1>
<p>__COUNT__ aset original bergaya GBA. Tidak ada karakter atau aset Pokémon/Nintendo. Setiap aset punya file <code>.png</code> dan <code>.aseprite</code>, ditambah <code>_sheet.png</code> serta <code>_sheet.json</code> untuk aset beranimasi.</p></div></header>
<div class="stage">
  <div class="screen"><canvas id="scene" width="960" height="1280"></canvas></div>
  <div>
    <div class="tabs">
      <button class="on" data-s="outdoor">Halaman gedung</button><button data-s="indoor">Ballroom pelaminan</button>
      <button class="on" data-c="modern">Modern</button><button data-c="adat">Adat Jawa</button>
    </div>
    <p class="note">Kedua adegan disusun di kanvas native <code>240×320</code> (layar HP portrait) hanya dari aset di bawah: tile, gedung, pelaminan, properti, karakter dengan animasi jalan, partikel kelopak mawar, dan bingkai dialog. Inilah bahan yang nanti dipakai di halaman undangan.</p>
  </div>
</div>
__CARDS__
</div>
<script>
const A=__ASSETS__;const I={};
const ready=Promise.all(Object.entries(A).map(([k,v])=>new Promise(r=>{const im=new Image();im.onload=r;im.src=v.src;I[k]=im;})));
const c=document.getElementById('scene'),x=c.getContext('2d');x.imageSmoothingEnabled=false;const S=4;
let scene='outdoor',couple='modern',t=0;
document.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{scene=b.dataset.s;document.querySelectorAll('[data-s]').forEach(o=>o.classList.toggle('on',o===b));walkY=0;});
document.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{couple=b.dataset.c;document.querySelectorAll('[data-c]').forEach(o=>o.classList.toggle('on',o===b));});
function spr(n,X,Y,fr=0,flip=false){const a=A[n];if(!a)return;const f=fr%a.f,w=a.w/a.scale,h=a.h/a.scale;x.save();if(flip){x.translate((X+w)*S,Y*S);x.scale(-1,1);X=0;Y=0;}x.drawImage(I[n],f*a.w,0,a.w,a.h,Math.round(X*S),Math.round(Y*S),w*S,h*S);x.restore();}
function tileFill(n,x0,y0,x1,y1){for(let y=y0;y<y1;y+=16)for(let X=x0;X<x1;X+=16)spr(n,X,y);}
const petals=Array.from({length:18},()=>({x:Math.random()*240,y:Math.random()*320,v:.25+Math.random()*.4,p:Math.random()*6}));
let walkY=0;
function dialog(name,text){spr('frame_dialog',53,268);x.save();x.font=(7*S)+'px "Press Start 2P"';x.fillStyle='#7a1f2b';x.fillText(name,62*S,281*S);x.fillStyle='#3a2a20';x.fillText(text,62*S,295*S);x.restore();}
function drawOutdoor(){
  const g=['tile_grass_a','tile_grass_b','tile_grass_c'];
  for(let y=0;y<320;y+=16)for(let X=0;X<240;X+=16)spr(((X*7+y*3)/16)%9===0?'tile_grass_flowers':g[((X+y)/16)%3],X,y);
  tileFill('tile_stone_path',96,100,144,320);
  for(let y=96;y<320;y+=16)spr('tile_carpet_red',112,y);
  spr('wedding_hall',52,-6);
  spr('janur_kuning',80,92);spr('janur_kuning',141,92,0,true);
  [130,180,230].forEach(y=>{spr('rose_pillar',84,y);spr('rose_pillar',144,y);});
  spr('string_light_lamp',20,120);spr('string_light_lamp',196,120);
  spr('obj_hedge',6,170);spr('obj_hedge',226,170);spr('obj_bush',30,250);spr('obj_bush',200,250);
  const fr=Math.floor(t/9);
  spr('guest_grandma_kebaya',40,178);spr('guest_grandpa_peci',56,176);spr('guest_man_batik',172,176);spr('guest_woman_dress',188,178);
  spr('guest_flower_girl',60,214);spr('guest_page_boy',170,214);
  walkY=(walkY+0.35)%140;const cy=96+walkY;
  spr('groom_'+couple+'_walk_down',101,cy,fr);spr('bride_'+couple+'_walk_down',119,cy,fr);
  spr('pet_bunny_ringbearer',110,cy+30,Math.floor(t/15));
  spr('emote_heart',112,cy-18+Math.sin(t/10)*2);
  dialog('MC ACARA','Hadirin, sambut pengantin!');
}
function drawIndoor(){
  tileFill('tile_marble',0,0,240,320);
  tileFill('tile_rose_aisle',104,104,136,320);
  spr('pelaminan_stage',56,4);
  const fr=Math.floor(t/20);
  spr('groom_'+couple+'_walk_down',101,52,0);spr('bride_'+couple+'_walk_down',120,52,0);
  spr('rose_arch',105,120);
  [[8,130],[180,130],[8,200],[180,200]].forEach(([X,Y])=>spr('dining_table',X,Y));
  spr('cake_3tier',62,136);spr('buffet_table',4,240);spr('guestbook_desk',150,240);spr('gift_chest_'+(fr%2?'open':'closed'),198,236);spr('angpao_box',182,206+40);
  spr('photo_booth',60,196);spr('pet_cat_flowercrown',70,234,Math.floor(t/15));spr('pet_cloud_spirit',150,100+Math.sin(t/14)*3,Math.floor(t/15));
  spr('guest_man_batik',112,224,0);spr('guest_woman_dress',124,226,0);
  dialog('RAKA & NADYA','Terima kasih sudah datang!');
}
function loop(){t++;x.clearRect(0,0,960,1280);scene==='outdoor'?drawOutdoor():drawIndoor();
  petals.forEach(p=>{p.y+=p.v;p.p+=.05;if(p.y>320){p.y=-8;p.x=Math.random()*240;}spr(p.p%6<3?'fx_petal':'fx_heart',p.x+Math.sin(p.p)*6,p.y);});
  if(t%40<20)spr('fx_sparkle',150,20);requestAnimationFrame(loop);}
ready.then(()=>{loop();
  document.querySelectorAll('canvas.anim').forEach(cv=>{const a=A[cv.dataset.n];cv.width=a.w;cv.height=a.h;const w=a.w/a.scale,h=a.h/a.scale;const zoom=cv.closest('.big')?Math.max(2,Math.min(8,Math.floor(480/w))):Math.min(12,Math.max(1,Math.floor(208/Math.max(w,h))));cv.style.width=w*zoom+'px';
    const cx=cv.getContext('2d');let f=0;const draw=()=>{cx.clearRect(0,0,a.w,a.h);cx.drawImage(I[cv.dataset.n],(f%a.f)*a.w,0,a.w,a.h,0,0,a.w,a.h);f++;};draw();if(a.f>1)setInterval(draw,170);});});
</script></body></html>"""
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(html.replace("__COUNT__", str(len(cat))).replace("__CARDS__", cards).replace("__ASSETS__", json.dumps(assets)))
print("wrote", OUT)
