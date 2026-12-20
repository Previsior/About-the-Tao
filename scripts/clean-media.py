"""Local-only media export. Install: python -m pip install Pillow PyMuPDF imageio-ffmpeg
Usage: python clean-media.py photo.jpg video.mp4 folder -o clean
"""
import argparse
import io
import json
import secrets
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path


PHOTOS = {".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".bmp", ".heic", ".heif"}
VIDEOS = {".mp4", ".m4v", ".mov", ".avi", ".webm", ".mkv"}
AUDIO = {".m4a", ".mp3", ".aac", ".flac", ".wav", ".ogg", ".opus", ".wma"}


def output_ext(path):
    ext = path.suffix.lower()
    if ext in PHOTOS:
        return ext if ext in {".png", ".gif", ".webp"} else (
            ".jpg" if ext in {".jpg", ".jpeg"} else ".png"
        )
    if ext in VIDEOS:
        return ".mp4"
    if ext in AUDIO:
        return ".wav" if ext == ".wav" else ".m4a"
    if ext == ".pdf":
        return ext
    raise ValueError(f"不支持的文件类型: {ext}")


def pixels(image):
    from PIL import ImageCms, ImageOps

    oriented = ImageOps.exif_transpose(image)
    alpha = "A" in oriented.getbands() or "transparency" in oriented.info
    frame = oriented.convert("RGBA" if alpha else "RGB")
    profile = oriented.info.get("icc_profile")
    if profile:
        source = oriented if oriented.mode in ("L", "CMYK") else frame.convert("RGB")
        rgb = ImageCms.profileToProfile(
            source, io.BytesIO(profile), ImageCms.createProfile("sRGB"), outputMode="RGB"
        )
        if alpha:
            rgb.putalpha(frame.getchannel("A"))
        frame = rgb
    if alpha:
        # Fully transparent pixels may still contain recoverable RGB values.
        frame.paste((0, 0, 0, 0), mask=frame.getchannel("A").point([255] + [0] * 255))
    frame.info.clear()
    return frame


def photo(src, dst):
    from PIL import Image, ImageSequence

    if src.suffix.lower() in {".heic", ".heif"}:
        from pillow_heif import register_heif_opener
        register_heif_opener()
    with Image.open(src) as image:
        ext = dst.suffix
        if ext in {".gif", ".webp"} and getattr(image, "is_animated", False):
            options = {"loop": image.info["loop"]} if "loop" in image.info else {}
            frames, durations = [], []
            for frame in ImageSequence.Iterator(image):
                frames.append(pixels(frame))
                durations.append(frame.info.get("duration", 100))
            if ext == ".gif":
                options.update(disposal=2)
            else:
                options.update(lossless=True)
            frames[0].save(dst, save_all=True, append_images=frames[1:],
                           duration=durations, **options)
        elif ext == ".jpg":
            # Only encode the primary still, never an MPO, thumbnail or motion trailer.
            data = io.BytesIO()
            pixels(image).convert("RGB").save(data, "JPEG", quality=93, subsampling=0)
            jpeg = data.getvalue()
            if jpeg.startswith(b"\xff\xd8\xff\xe0\x00\x10JFIF\x00"):
                jpeg = jpeg[:2] + jpeg[20:]
            dst.write_bytes(jpeg)
        else:
            if getattr(image, "is_animated", False) and image.format in {"PNG", "AVIF"}:
                raise ValueError("暂不支持此动画，请先转换为 GIF 或 WebP")
            pixels(image).save(dst, lossless=True)


def pdf(src, dst):
    import pymupdf

    with pymupdf.open(src) as original, pymupdf.open() as clean:
        if not original.is_pdf or original.needs_pass:
            raise ValueError("需要未加密的 PDF")
        for page in original:
            raster = page.get_pixmap(dpi=180, colorspace=pymupdf.csRGB, alpha=False)
            target = clean.new_page(width=page.rect.width, height=page.rect.height)
            # Keep line art lossless, cap the size of pages containing large photos.
            if len(zlib.compress(raster.samples, 1)) > 800_000:
                from PIL import Image
                data = io.BytesIO()
                Image.frombytes("RGB", (raster.width, raster.height), raster.samples).save(
                    data, "JPEG", quality=92, subsampling=0
                )
                ref = target.insert_image(target.rect, stream=data.getvalue(), keep_proportion=False)
            else:
                ref = target.insert_image(target.rect, pixmap=raster, keep_proportion=False)
            clean.xref_set_key(ref, "ColorSpace", "/DeviceRGB")
        clean.xref_set_key(clean.pdf_catalog(), "Info", "null")
        clean.save(dst, garbage=4, deflate=True, no_new_id=True)


def strip_mp4_tags(path):
    # Even bitexact FFmpeg can add an empty iTunes metadata tree. Replace tag
    # boxes with zeroed padding so fast-start chunk offsets remain valid.
    def walk(file, start, end):
        while start < end:
            file.seek(start)
            size, kind = struct.unpack(">I4s", file.read(8))
            if size == 1:
                size, = struct.unpack(">Q", file.read(8))
            if size < file.tell() - start or start + size > end:
                raise ValueError("MP4 结构异常")
            if kind in {b"moov", b"trak", b"mdia"}:
                walk(file, file.tell(), start + size)
            elif kind in {b"udta", b"meta", b"uuid"}:
                file.seek(start)
                file.write(struct.pack(">I4s", size, b"free") + bytes(size - 8))
            start += size

    with path.open("r+b") as file:
        walk(file, 0, path.stat().st_size)


def audiovisual(src, dst):
    from imageio_ffmpeg import get_ffmpeg_exe

    # Some MP3s have a non-audio trailer. Decode the audio and discard invalid packets.
    strict = (["-fflags", "+discardcorrupt", "-max_error_rate", "0.01", "-loglevel", "fatal"]
              if src.suffix.lower() == ".mp3" else ["-xerror"])
    args = [get_ffmpeg_exe(), "-nostdin", "-hide_banner", "-loglevel", "error",
            *strict, "-protocol_whitelist", "file", "-i", str(src),
            "-map_metadata", "-1", "-map_metadata:s", "-1", "-map_chapters", "-1",
            "-sn", "-dn", "-bitexact", "-abort_on", "empty_output"]
    if dst.suffix == ".mp4":
        args += ["-map", "0:V:0", "-map", "0:a:0?",
                 "-vf", "sidedata=mode=delete,pad=ceil(iw/2)*2:ceil(ih/2)*2",
                 "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "22", "-preset", "fast",
                 "-bsf:v", "filter_units=remove_types=6", "-metadata:s:v", "encoder= ",
                 "-metadata:s:v", "handler_name= "]
    else:
        args += ["-map", "0:a:0", "-vn"]
    if dst.suffix == ".wav":
        args += ["-c:a", "pcm_s16le"]
    else:
        args += ["-c:a", "aac", "-b:a", "192k", "-metadata:s:a", "handler_name= ",
                 "-write_tmcd", "0", "-movflags", "+faststart"]
    subprocess.run([*args, str(dst)], check=True)
    if dst.suffix in {".mp4", ".m4a"}:
        strip_mp4_tags(dst)


def export(jobs, directory):
    # Publish only after every item in this batch has been rebuilt successfully.
    directory.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=directory) as staging:
        ready = []
        for i, (src, name) in enumerate(jobs, 1):
            try:
                if Path(name).name != name or Path(name).suffix != output_ext(src):
                    raise ValueError("输出名称或类型不匹配")
                target = directory / name
                if target.exists() or target.is_symlink():
                    raise ValueError("拒绝覆盖已有文件")
                temp = Path(staging) / name
                if target.suffix == ".pdf":
                    pdf(src, temp)
                elif src.suffix.lower() in PHOTOS:
                    photo(src, temp)
                else:
                    audiovisual(src, temp)
                if not temp.stat().st_size:
                    raise ValueError("输出为空")
                ready.append((temp, target))
                if i % 25 == 0:
                    print(f"{i}/{len(jobs)}", flush=True)
            except Exception as error:
                raise RuntimeError(f"{src}: {error}") from error
        for temp, target in ready:
            temp.rename(target)


def main():
    parser = argparse.ArgumentParser(description="从可见画面和声音重新生成媒体副本，不覆盖原件")
    parser.add_argument("inputs", nargs="*", type=Path, help="一个或多个文件、文件夹（递归）")
    parser.add_argument("-o", "--output", type=Path, default=Path("clean"), help="输出目录，默认 clean")
    parser.add_argument("--batch", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    directory = args.output.resolve()
    if args.batch:
        jobs = [(Path(src), name) for src, name in json.load(sys.stdin)]
    else:
        files = []
        for item in args.inputs:
            item = item.resolve(strict=True)
            if item.is_dir():
                if item.is_relative_to(directory):
                    parser.error("请将输出目录与输入目录分开")
                files.extend(p for p in item.rglob("*") if p.is_file() and
                             not p.is_symlink() and not p.is_relative_to(directory)
                             and p.name.lower() not in {"thumbs.db", ".ds_store", "desktop.ini"})
            else:
                files.append(item)
        jobs = [(src, secrets.token_hex(16) + output_ext(src)) for src in dict.fromkeys(files)]
    if not jobs:
        parser.error("没有输入文件")
    export(jobs, directory)
    if not args.batch:
        for src, name in jobs:
            print(f"{src} -> {directory / name}")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        sys.exit(f"处理失败: {error}")
