set -eu
python -u balanced_extract.py fetch
export PYTHONPATH=..
for f in tips.npz sig image_encoder.py;do ln -sfn ../$f $f;done
python -u balanced_extract.py
