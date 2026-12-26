while pgrep -f geo.py >/dev/null; do sleep 2; done
for v in gb20 br08 br16 ad21; do for p in tub wheel; do nice "${PYTHON:-python3}" plate.py $v $p $1 $2 2>&1 | grep -i "error\|trace\|line \|Saved"; done; done
echo ALLDONE
