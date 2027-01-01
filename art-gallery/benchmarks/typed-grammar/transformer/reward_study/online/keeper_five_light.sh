set -eu
remote="cd ~/prodegal/benchmarks/typed-grammar/portable/runtime/scratch/keeper12088/balanced && source ../../../../env.sh && export PYTHONPATH=.:.. OPENBLAS_NUM_THREADS=2"
{ sed -e 's@../keeper-five@../keeper-five-light@' -e '/^def deep()/,$d' keeper_five.py; cat keeper_five_light.py; } | python3 ../../../../title-lora/cuda/remote.py --host aerlevsedi "$remote && mkdir -p ../keeper-five-light && cat > ../keeper-five-light/driver.tmp && mv ../keeper-five-light/driver.tmp ../keeper-five-light/driver.py && python ../keeper-five-light/driver.py"
