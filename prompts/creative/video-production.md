[All categories](../../README.md) · [Creative production](README.md)

# Produce a beat-synced local AI video edit

**Bring** raw photos or clips, audio track or dialogue clips, target aspect ratio, runtime goal, and any strict exclusions.

**Example brief**

> Turn a weekend trip folder of 80 phone photos, 12 short clips, and one song into a 90-second 16:9 60fps montage with denoised spoken clips, word-synced captions, a 4K master, and a shareable 1080p copy under 25 MB. Exclude any clip longer than 15 minutes.

## Copy this prompt

Replace the bracketed slots with your material. Leave optional slots blank when they do not apply.

```text
Plan, assemble, render, and visually verify a complete local-first video edit without modifying raw source files in place.

My media and brief: [brief: Raw media folders, soundtrack or voice clips, target aspect ratio, runtime, and creative mood]
Constraints and exclusions: [constraints: Optional duration caps, excluded clips/subjects, file-size limits, or delivery formats]

1. Preflight the local video toolchain and isolate project folders

Inspect available local binaries (`ffmpeg`, `ffprobe`, `uv`, `auto-editor`, `whisper-ctranslate2`, and Node.js 20+ for Remotion 4.x) or run `cec setup-video --check` when `cec-harness` is installed. If required binaries are missing, present the exact OS install commands (`cec setup-video --dry-run` / `--install`) before rendering. Isolate every run inside `raw/` (read-only), `manifest/`, `work/`, `remotion-studio/`, and `exports/` so raw media is never overwritten.

2. Scan media, enforce exclusions, and inspect contact sheets

Probe every photo and clip with `ffprobe` (respecting stream/EXIF rotation tags) to write `manifest/media_manifest.json` with dimensions, orientation, FPS, duration, and audio presence. Apply strict duration or content exclusions upfront (logging excluded files explicitly so downstream scripts cannot accidentally ingest them). Generate visual contact sheets of candidate stills and inspect them directly before locking the curated shot list.

3. Map music beats, energy curves, and dialogue timings

When editing to music, extract BPM, beat timestamps, strong onset accents, and a 1-second RMS energy curve into `manifest/beat_map.json` so intro, verse, chorus, and outro pacing follow real musical shifts instead of arbitrary uniform slide durations. For talking-head or documentary footage, trim dead air with `auto-editor` and generate word-level timestamps with `whisper-ctranslate2` before building captions.

4. Polish media and build the composition

Prepare curated stills with Lanczos scaling and light unsharp/color balance, denoise spoken dialogue (`afftdn` + highpass/lowpass + `loudnorm` to `-14 LUFS`), and encode intermediate clips with hardware acceleration (`h264_nvenc` / `h264_videotoolbox`) or universal `libx264` at `yuv420p`. Author the timeline in Remotion 4.x (or deterministic FFmpeg filtergraphs for direct cuts) with aspect-safe framing, purposeful transitions, legible safe-area captions, and zero clipped text.

5. Render dual deliverables and verify streams plus visual frames

Produce the primary master (such as a 4K UHD 60fps master via `--scale=2 --crf=15` or native 1080p60) plus a supersampled shareable MP4 (`-pix_fmt yuv420p -movflags +faststart`) when messaging/mobile delivery is requested. Probe every export with ffprobe for h264, aac, yuv420p, and non-zero duration, then visually inspect 5 extracted still frames (start through end) before delivery. Confirm zero black frames, clean framing, and legible captions.

6. Deliverable

Verified final MP4 export(s), media and beat manifests, reproducible render scripts, and a 5-frame QA report.

Include exact `ffprobe` stream specs, excluded files, and visual inspection findings for all 5 extracted frames.
```

## What a useful answer looks like

> Scanned 84 photos and 14 clips (`2` clips over 15 minutes excluded in `media_manifest.json`). Analyzed soundtrack at 98.4 BPM with chorus peak at `42.0s`. Denoised 3 dialogue clips (`afftdn` + `loudnorm` `-14 LUFS`), rendered 4K UHD 60fps master (`3840x2160`, `h264`/`aac`, `yuv420p`, `92.4s`) and supersampled 1080p60 shareable copy (`21.6 MB`). Extracted and visually verified 5 QA stills (`01_start` through `05_end`) with zero cropped heads or clipped captions.

Rendering directly from raw phone footage without rotation-aware probing, exclusion guards, and frame inspection hides rotated clips, harsh background hiss, and clipped captions until playback.

## Why this check matters

Mobile players reject `yuv444p` or mismatched stream layouts even when desktop players open them cleanly. Probing final streams and inspecting extracted frames confirms playback compatibility and visual framing before handoff. [FFmpeg H.264 Encoding Guide](https://trac.ffmpeg.org/wiki/Encode/H.264)
