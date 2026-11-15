#!/bin/bash
set -e
T=/tmp/tr; C=/tmp/cards; O=/tmp/seg; mkdir -p $O; rm -f $O/*
SND=/home/user/workspace/sonapur/assets/snd; MUS=/home/user/workspace/sonapur/assets/mus
G="eq=contrast=1.16:saturation=1.28:gamma=0.97,colorbalance=rs=-0.04:bs=0.05:rh=0.06:bh=-0.05,vignette=PI/5,noise=alls=5:allf=t"
seg(){ # name src grade-extra
  ffmpeg -v error -y -framerate 24 -i $2/%04d.jpg -vf "scale=1080:1920:flags=lanczos,${3:-null},$G,format=yuv420p" -c:v libx264 -preset medium -crf 16 -r 24 $O/$1.mp4; }
card(){ ffmpeg -v error -y -framerate 24 -i $C/$1/%04d.jpg -vf "format=yuv420p" -c:v libx264 -preset medium -crf 16 -r 24 $O/$1.mp4; }
ORDER="c0 s1_sky c1 s2_bridge c2 s4_rain c3 s3_car s5_chase s6_gun s7_kneel c4 int0 int1 int2 int3 s8_squad logo end"
for s in $ORDER; do
  case $s in
    s4_rain) seg $s $T/$s "eq=gamma=1.25:brightness=0.02";;
    s7_kneel|s6_gun) seg $s $T/$s "eq=gamma=1.08";;
    s*) seg $s $T/$s;;
    *) card $s;;
  esac
done
rm -f $O/list.txt; for s in $ORDER; do echo "file '$O/$s.mp4'" >> $O/list.txt; done
ffmpeg -v error -y -f concat -safe 0 -i $O/list.txt -c copy $O/video.mp4
# timeline
python3 - <<'PY' > $O/times.txt
import glob
order="c0 s1_sky c1 s2_bridge c2 s4_rain c3 s3_car s5_chase s6_gun s7_kneel c4 int0 int1 int2 int3 s8_squad logo end".split()
t=0
for s in order:
    d='/tmp/tr/'+s if s.startswith('s') else '/tmp/cards/'+s
    n=len(glob.glob(d+'/*.jpg')); print(s, round(t,3), round(n/24,3)); t+=n/24
print('total', round(t,3))
PY
cat $O/times.txt
