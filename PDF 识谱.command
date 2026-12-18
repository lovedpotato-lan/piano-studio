#!/bin/zsh
set -eu
cd "${0:A:h}"
engine="../Audiveris.app/Contents/MacOS/Audiveris"
[[ -x "$engine" ]] || engine="/Applications/Audiveris.app/Contents/MacOS/Audiveris"
if [[ ! -x "$engine" ]]; then
 echo "请将 Audiveris.app 放在本项目上一级目录或应用程序文件夹。"; exit 1
fi
pdf="${1:-}"
if [[ -z "$pdf" ]]; then
 pdf=$(/usr/bin/osascript -e 'POSIX path of (choose file with prompt "选择钢琴五线谱 PDF" of type {"com.adobe.pdf"})')
fi
out="${2:-$PWD/../私人曲库}/${pdf:t:r}-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$out"
echo "正在本机识谱，请等候。输出目录为 $out"
"$engine" -batch -export -output "$out" -- "$pdf" >"$out/识谱日志.txt" 2>&1 || echo "识谱引擎报告警告，请查看日志。"
files=("$out"/**/*.mxl(N))
if (( ${#files} != 1 )); then
 echo "未得到一份完整的 MusicXML。请用 Audiveris 打开 .omr 工程校正后再导出。"; exit 1
fi
pkg="$out/${pdf:t:r}.piano.json"
if [[ -x ./mac/Package ]];then
 ./mac/Package "$pdf" "$files[1]" "$pkg"
else
 swift mac/Package.swift "$pdf" "$files[1]" "$pkg"
fi
echo "在琴伴中点曲库 → 导入曲目，选择 $pkg。自动识别后，请务必先校谱。"
if [[ $# -eq 0 ]]; then open -R "$pkg";open "https://lovedpotato-lan.github.io/piano-studio/";fi
