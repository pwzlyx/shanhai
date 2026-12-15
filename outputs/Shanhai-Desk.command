#!/bin/zsh
# Open only the local project paired with this launcher.
set -u
cd -- "${0:A:h}/.." || exit 1
if [[ ! -f workbench/server.py ]]; then
  print "请将启动文件保留在山海行项目的 outputs 文件夹内。"
  read -k 1 "key?按任意键关闭"
  exit 1
fi
if ! /usr/bin/python3 -B workbench/server.py --open; then
  print "工作台启动失败，请检查 Python 3、端口和 workbench/data/desk.log。"
  read -k 1 "key?按任意键关闭"
  exit 1
fi
