"""Download a Spotify playlist as audio files with lyrics (uses the spotdl tool).

Usage (run from the repository root):
    python scripts/download_playlist.py <spotify_playlist_url> Portalis/assets/audio/songs

The birthday card plays songs from Portalis/assets/audio/songs/. The deploy workflow
lists that folder into songs.json.
"""
import subprocess
import sys
from pathlib import Path


def download_playlist(url: str, out_dir: Path) -> None:
    if "open.spotify.com/playlist/" not in url:
        raise ValueError(f"Not a Spotify playlist URL: {url}")

    out_dir.mkdir(parents=True, exist_ok=True)
    template = str(out_dir / "{artists} - {title}.{output-ext}")

    subprocess.run(
        [
            "spotdl", "download", url,
            "--output", template,
            "--lyrics", "synced",
            "--generate-lrc",
        ],
        check=True,
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python download_playlist.py <playlist_url> <output_folder>")

    download_playlist(sys.argv[1], Path(sys.argv[2]))