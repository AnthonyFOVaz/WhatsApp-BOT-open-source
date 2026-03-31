#!/usr/bin/env python3
import argparse
import json
import os
import sys


def parse_args():
    parser = argparse.ArgumentParser(description="Transcreve um arquivo de audio local com faster-whisper.")
    parser.add_argument("input_path", help="Caminho do arquivo de audio")
    parser.add_argument("--model", default=os.environ.get("TRANSCRIPTION_MODEL", "base"))
    parser.add_argument("--language", default=os.environ.get("TRANSCRIPTION_LANGUAGE", "pt"))
    return parser.parse_args()


def main():
    args = parse_args()

    if not os.path.exists(args.input_path):
      raise SystemExit("Arquivo de audio nao encontrado.")

    try:
        from faster_whisper import WhisperModel
    except Exception as exc:
        raise SystemExit(f"faster-whisper indisponivel: {exc}") from exc

    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        args.input_path,
        language=args.language or None,
        vad_filter=True,
        beam_size=3,
    )

    text_parts = []
    for segment in segments:
        piece = str(segment.text or "").strip()
        if piece:
            text_parts.append(piece)

    payload = {
        "text": " ".join(text_parts).strip(),
        "language": getattr(info, "language", "") or "",
    }
    print(json.dumps(payload, ensure_ascii=False))


if __name__ == "__main__":
    main()
