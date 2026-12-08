"""Export the canonical editable source with the existing draw.io Desktop renderer."""
from pathlib import Path
import os, subprocess, sys
HERE = Path(__file__).resolve().parent
exe = Path(sys.argv[1]) if len(sys.argv)>1 else Path(os.environ['TEMP'])/'nexedu-class-drawio-renderer/draw.io.exe'
if not exe.is_file(): raise SystemExit('Pass the absolute path to draw.io.exe as the first argument.')
source = HERE/'nexedu-usecase.drawio'
for fmt in ('png','svg'):
    result = subprocess.run([str(exe),'--export','--format',fmt,'--theme','light','--width','1900','--output',str(source.with_suffix('.'+fmt)),str(source)],capture_output=True,text=True,timeout=60,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode: raise RuntimeError(result.stderr or result.stdout)
    print(fmt, result.returncode, flush=True)
