"""Use valid keys with a local delivery double. Nothing goes to a push provider."""
import subprocess,os
from pathlib import Path
from db import workspace
os.chdir(Path(__file__).resolve().parent.parent)
with workspace() as env:
 subprocess.run(['node','tests/push.cjs'],env=env,check=True)
