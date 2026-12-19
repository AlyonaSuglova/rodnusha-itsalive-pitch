import argparse
import io
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path
from lxml import etree as ET
from PIL import Image
from fullscreen import split_episodes

ROOT=Path(__file__).resolve().parents[2]
TEMPLATE=Path(__file__).with_name("template.pptx")
P="http://schemas.openxmlformats.org/presentationml/2006/main"
R="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
CAMERAS=("f3","cam2","surf")
EPISODES={"16":1,"17":2,"18":3,"19":4}
CROPS=((76,211,796,960),(812,211,1408,960),(1424,211,1845,960))
NAME="Rodnusha-ITSALIVE"

def xml(node):
    return ET.tostring(node,encoding="UTF-8",xml_declaration=True,standalone=True)

def jpeg(poster, crop=None):
    if crop is None:
        return poster.read_bytes()
    with Image.open(poster) as image:
        stream=io.BytesIO()
        image.crop(crop).convert("RGB").save(stream,format="JPEG",quality=94)
        return stream.getvalue()

def filter_media(slide,keep):
    ns={"p":P, "a":"http://schemas.openxmlformats.org/drawingml/2006/main"}
    videos=slide.xpath(".//p:pic[p:nvPicPr/p:nvPr/a:videoFile]",namespaces=ns)
    for index,picture in enumerate(videos):
        if index in keep:continue
        shape_id=picture.find(f".//{{{P}}}cNvPr").get("id")
        picture.getparent().remove(picture)
        for target in slide.xpath(f".//p:spTgt[@spid='{shape_id}']",namespaces=ns):
            node=target
            while node.getparent() is not None and ET.QName(node).localname not in {"par","video"}:
                node=node.getparent()
            if node.getparent() is not None:node.getparent().remove(node)
    if not keep:
        timing=slide.find(f"{{{P}}}timing")
        if timing is not None:slide.remove(timing)

def make_powerpoint(frames, output, slides):
    changes={}
    visible={slide["id"]:slide for slide in slides}
    replacements={}
    with zipfile.ZipFile(TEMPLATE) as base:
        presentation=ET.fromstring(base.read("ppt/presentation.xml"))
        relationships=ET.fromstring(base.read("ppt/_rels/presentation.xml.rels"))
        targets={rel.get("Id"):rel.get("Target") for rel in relationships}
        order=presentation.find(f"{{{P}}}sldIdLst")
        by_id={}
        for child in list(order):
            target=targets[child.get(f"{{{R}}}id")]
            number=int(re.search(r"slide(\d+)\.xml$",target)[1])
            by_id[f"{number:02}"]=child
            order.remove(child)
        for slide in slides:order.append(by_id[slide["id"]])
        changes["ppt/presentation.xml"]=xml(presentation)
        for id,slide in visible.items():
            n=int(id)
            poster=frames/(id+".jpg")
            filename="image.jpeg" if n==1 else f"image{n}.jpeg"
            changes["ppt/media/"+filename]=poster.read_bytes()
            part=f"ppt/slides/slide{n}.xml"
            if id in EPISODES:
                key={"16":"f1","17":"f2","18":"a3","19":"f4"}[id]
                keep={0} if key in slide["cameras"] else set()
                node=ET.fromstring(base.read(part))
                filter_media(node,keep)
                changes[part]=xml(node)
                changes[f"ppt/media/rodnusha-{id}-1.jpg"]=jpeg(poster,(640,0,1280,1080))
            if id=="14":
                node=ET.fromstring(base.read(part))
                filter_media(node,{i for i,key in enumerate(CAMERAS) if key in slide["cameras"]})
                changes[part]=xml(node)
                for i,crop in enumerate(CROPS,1):changes[f"ppt/media/rodnusha-14-{i}.jpg"]=jpeg(poster,crop)
            recording=frames/id/"frames.txt"
            motion=f"ppt/media/rodnusha-{id}-1.mp4"
            if recording.is_file() and motion in base.namelist():
                clip=recording.parent/"clip.mp4"
                subprocess.run(["ffmpeg","-v","error","-nostdin","-y","-f","concat","-safe","0","-i","frames.txt",
                                "-vf","fps=24,format=yuv420p","-an","-c:v","libx264","-preset","veryfast",
                                "-crf","20","-threads","2","-movflags","+faststart",str(clip)],cwd=recording.parent,check=True)
                replacements[motion]=clip
                changes[f"ppt/media/rodnusha-{id}-1.jpg"]=poster.read_bytes()
        with zipfile.ZipFile(output, "w",compression=zipfile.ZIP_DEFLATED,compresslevel=2) as deck:
            for entry in base.infolist():
                name=entry.filename
                if name in changes:deck.writestr(name,changes[name])
                elif name in replacements:deck.write(replacements[name],name,compress_type=zipfile.ZIP_STORED)
                else:
                    with base.open(entry) as before,deck.open(name,"w") as after:shutil.copyfileobj(before,after)
            for id,episode in EPISODES.items():
                source=ROOT/"pitch/assets/video"/f"episode-{episode:02}-final.mp4"
                deck.write(source,f"ppt/media/rodnusha-{id}-1.mp4",compress_type=zipfile.ZIP_STORED)
    with zipfile.ZipFile(output) as deck:
        assert deck.testzip() is None
        order=ET.fromstring(deck.read("ppt/presentation.xml")).find(f"{{{P}}}sldIdLst")
        assert len(order)==len(slides)

def export(frames,output,theme):
    slides=json.loads((frames/"slides.json").read_text(encoding="utf-8"))
    output.mkdir(parents=True,exist_ok=True)
    deck=output/(NAME+".pptx")
    with tempfile.TemporaryDirectory(prefix="rodnusha-pptx-") as directory:
        interactive=Path(directory)/"slides.pptx"
        make_powerpoint(frames,interactive,slides)
        split_episodes(interactive,deck,ROOT/"pitch/assets/video")
    with zipfile.ZipFile(output/"Rodnusha-PowerPoint.zip","w") as archive:archive.write(deck,deck.name)
    images=[Image.open(frames/(slide["id"]+".jpg")).convert("RGB") for slide in slides]
    try:
        images[0].save(output/(NAME+".pdf"),save_all=True,append_images=images[1:],resolution=144,quality=95,title="Роднуша — ITSALIVE")
    finally:
        for image in images:image.close()
    with zipfile.ZipFile(output/"Rodnusha-Site.zip","w",compression=zipfile.ZIP_DEFLATED,compresslevel=2) as archive:
        for name in (".nojekyll","onest-license.txt","oswald-license.txt"):archive.write(ROOT/name,name)
        for path in sorted((ROOT/"pitch").rglob("*")):
            if path.is_file():archive.write(path,path.relative_to(ROOT).as_posix())
        starter=(ROOT/"index.html").read_bytes().replace(b"light.html",theme.encode()+b".html")
        archive.writestr("index.html",starter)
        archive.writestr("Открыть показ.html",starter)
    for filepath in output.iterdir():
        print(filepath.name,filepath.stat().st_size)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("frames",type=lambda s:Path(s).resolve())
    parser.add_argument("output",type=lambda s:Path(s).resolve())
    parser.add_argument("theme",choices=("light","dark"))
    args=parser.parse_args()
    export(args.frames,args.output,args.theme)
