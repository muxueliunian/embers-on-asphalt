cd "$(dirname "$0")"; mkdir -p out
for v in ad21 br16; do nice "${PYTHON:-python3}" asset.py $v > out/as_$v.log 2>&1 & done; wait
for v in gb20 br08; do nice "${PYTHON:-python3}" asset.py $v > out/as_$v.log 2>&1 & done; wait
echo ALLDONE > out/as_done
