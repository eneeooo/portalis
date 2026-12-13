import subprocess
import sys
from pathlib import Path


def download_playlist(url: str, out_dir: Path) -> None:
    if "open.spotify.com/playlist/" not in url:
        raise ValueError(f"Not a Spotify playlist URL: {url}")

    out_dir.mkdir(parents=True, exist_ok=True)
    template = str(out_dir / "{artists} - {title}.{output-ext}")

    subprocess.run(
        ["spotdl", "download", url, "--output", template],
        check=True,
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit("Usage: python download_playlist.py <playlist_url> <output_folder>")

    download_playlist(sys.argv[1], Path(sys.argv[2]))
