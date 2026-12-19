import copy
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path
from lxml import etree as ET

P = "http://schemas.openxmlformats.org/presentationml/2006/main"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
CT = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"
NS = {"p": P, "a": A, "r": R}
EPISODE_IDS = (16, 17, 18, 19)

def tag(namespace, name):
    return f"{{{namespace}}}{name}"

def serialize(element):
    return ET.tostring(element, encoding="UTF-8", xml_declaration=True, standalone=True)

def duration(path):
    report = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(path)], capture_output=True, text=True, errors="replace")
    hours, minutes, seconds = re.search(r"Duration: (\d+):(\d+):(\d+\.\d+)", report.stderr).groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)

def render_episode(original, video, poster):
    length = duration(original)
    filter_video = (
        "fps=24,scale=w='trunc(min(1920,1080*iw/ih)/2)*2':h='trunc(min(1080,1920*ih/iw)/2)*2':flags=lanczos,"
        "pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p,"
        f"tpad=stop_mode=clone:stop_duration=1.35,fade=t=out:st={length+.65:.3f}:d=0.65"
    )
    if not video.is_file():
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(original), "-map", "0:v:0", "-map", "0:a:0",
                        "-vf", filter_video, "-af", "apad", "-t", f"{length+1.35:.3f}", "-c:v", "libx264",
                        "-preset", "veryfast", "-crf", "18", "-profile:v", "high", "-level:v", "4.1", "-threads", "3",
                        "-c:a", "aac", "-b:a", "224k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", str(video)], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-i", str(video), "-frames:v", "1",
                    "-q:v", "2", str(poster)], check=True)
    return round(duration(video) * 1000)

def add_auto_play(slide, milliseconds):
    timing = slide.find("p:timing", NS)
    effect = timing.find(".//p:cTn[@nodeType='clickEffect']", NS)
    effect.set("nodeType", "afterEffect")
    sequence = timing.find(".//p:cTn[@nodeType='mainSeq']", NS)
    delay = sequence.find("./p:childTnLst/p:par/p:cTn/p:stCondLst", NS)
    condition = ET.SubElement(delay, tag(P, "cond"), evt="onBegin", delay="0")
    ET.SubElement(condition, tag(P, "tn"), val=sequence.get("id"))
    timing.find(".//p:cmd/p:cBhvr/p:cTn", NS).set("dur", str(milliseconds))
    timing.find(".//p:video", NS).set("fullScrn", "0")
    slide.insert(slide.index(timing), ET.Element(tag(P, "transition"), advClick="1", advTm="100"))

def split_episodes(source, output, web=None, rendered=None):
    with tempfile.TemporaryDirectory(prefix="rodnusha-episodes-") as temp, zipfile.ZipFile(source) as base:
        scratch = Path(temp)
        changes = {}
        media = {}
        presentation = ET.fromstring(base.read("ppt/presentation.xml"))
        rels = ET.fromstring(base.read("ppt/_rels/presentation.xml.rels"))
        content = ET.fromstring(base.read("[Content_Types].xml"))
        order = presentation.find("p:sldIdLst", NS)
        dimensions = presentation.find("p:sldSz", NS)
        relationship_type = ET.QName(rels).namespace
        ct_namespace = ET.QName(content).namespace
        by_target = {rel.get("Target").rsplit("/", 1)[-1]: rel.get("Id") for rel in rels}
        order_positions = {node.get(tag(R, "id")): node for node in order}
        pptx_ids = {int(node.get("id")) for node in order}
        part_ids = [int(re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name)[1])
                    for name in base.namelist() if re.fullmatch(r"ppt/slides/slide(\d+)\.xml", name)]
        next_part, next_id = max(part_ids) + 1, max(pptx_ids) + 1

        for n in EPISODE_IDS:
            ref = order_positions.get(by_target.get(f"slide{n}.xml"))
            if ref is None:
                continue
            part = f"ppt/slides/slide{n}.xml"
            relpath = f"ppt/slides/_rels/slide{n}.xml.rels"
            preview = ET.fromstring(base.read(part))
            tree = preview.find(".//p:spTree", NS)
            video = next(iter(
                tree.xpath("./p:pic[p:nvPicPr/p:nvPr/a:videoFile]", namespaces=NS)), None)
            if video is None:
                continue
            clip = copy.deepcopy(preview)
            clip_tree = clip.find(".//p:spTree", NS)
            clip_video = clip_tree.xpath("./p:pic[p:nvPicPr/p:nvPr/a:videoFile]", namespaces=NS)[0]
            clip.find("p:cSld", NS).set("name", f"Серия {n-15} · воспроизведение")
            for shape in list(clip_tree):
                if shape is not clip_video and ET.QName(shape).localname not in {"nvGrpSpPr", "grpSpPr"}:
                    clip_tree.remove(shape)
            transform = clip_video.find("p:spPr/a:xfrm", NS)
            transform.find("a:off", NS).attrib.update({"x": "0", "y": "0"})
            transform.find("a:ext", NS).attrib.update({"cx": dimensions.get("cx"), "cy": dimensions.get("cy")})
            tree.remove(video)
            preview.remove(preview.find("p:timing", NS))

            basename = f"rodnusha-{n}-1"
            video_name, poster_name = basename + ".mp4", basename + ".jpg"
            original = scratch / f"original-{n}.mp4"
            if web is not None:
                original = Path(web)/f"episode-{n-15:02}-final.mp4"
            else:
                with base.open("ppt/media/" + video_name) as inside, original.open("wb") as file:
                    shutil.copyfileobj(inside, file)
            video_file = (Path(rendered) if rendered else scratch) / video_name
            poster_file = scratch / poster_name
            length = render_episode(original, video_file, poster_file)
            media["ppt/media/" + video_name] = video_file
            changes["ppt/media/" + poster_name] = poster_file.read_bytes()
            add_auto_play(clip, length)

            preview_rels = ET.fromstring(base.read(relpath))
            clip_rels = copy.deepcopy(preview_rels)
            for rel in list(preview_rels):
                if rel.get("Target").endswith((video_name, poster_name)):
                    preview_rels.remove(rel)
            for rel in list(clip_rels):
                if not (rel.get("Target").endswith((video_name, poster_name)) or rel.get("Type").endswith("/slideLayout")):
                    clip_rels.remove(rel)
            changes[part] = serialize(preview)
            changes[relpath] = serialize(preview_rels)
            new_part = f"ppt/slides/slide{next_part}.xml"
            changes[new_part] = serialize(clip)
            changes[f"ppt/slides/_rels/slide{next_part}.xml.rels"] = serialize(clip_rels)
            rel_id = f"rIdEpisode{n}"
            ET.SubElement(rels, tag(relationship_type, "Relationship"), Id=rel_id, Type=R+"/slide", Target="slides/"+Path(new_part).name)
            ET.SubElement(content, tag(ct_namespace, "Override"), PartName="/"+new_part, ContentType=CT)
            item = ET.Element(tag(P, "sldId"), id=str(next_id))
            item.set(tag(R, "id"), rel_id)
            order.insert(order.index(ref)+1, item)
            next_part += 1
            next_id += 1

        changes["ppt/presentation.xml"] = serialize(presentation)
        changes["ppt/_rels/presentation.xml.rels"] = serialize(rels)
        changes["[Content_Types].xml"] = serialize(content)
        if "docProps/app.xml" in base.namelist():
            app = ET.fromstring(base.read("docProps/app.xml"))
            count = next((el for el in app if ET.QName(el).localname == "Slides"), None)
            if count is not None:
                count.text = str(len(order))
                changes["docProps/app.xml"] = serialize(app)
        with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=2) as final:
            for entry in base.infolist():
                name = entry.filename
                if name in changes:
                    final.writestr(name, changes.pop(name))
                elif name in media:
                    final.write(media.pop(name), name, compress_type=zipfile.ZIP_STORED)
                else:
                    with base.open(entry) as before, final.open(name, "w") as after:
                        shutil.copyfileobj(before, after)
            for name, body in changes.items():
                final.writestr(name, body)
            for name, file in media.items():
                final.write(file, name, compress_type=zipfile.ZIP_STORED)
    with zipfile.ZipFile(output) as final:
        assert final.testzip() is None

if __name__ == "__main__":
    split_episodes(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]))
