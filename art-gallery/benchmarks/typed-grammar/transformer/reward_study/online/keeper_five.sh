set -eu
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-five && cat > ../keeper-five/keeper_five.tmp && mv ../keeper-five/keeper_five.tmp ../keeper-five/keeper_five.py && python ../keeper-five/keeper_five.py" <keeper_five.py
