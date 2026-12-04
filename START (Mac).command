#!/bin/bash
# Double-click to install and open OceanFinder (first time: right-click › Open).
cd "$(dirname "$0")" && bash bin/start.sh
echo; read -n 1 -s -r -p "  Press any key to close this window"
