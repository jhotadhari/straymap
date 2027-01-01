cmake_minimum_required(VERSION 3.13)
project(linestringheights C)

add_library(linestringheights SHARED linestringheights.c)
# sqlite3ext.h includes sqlite3.h: the one of the SQLite that loads the extension.
target_include_directories(linestringheights PRIVATE "${OP_SQLITE_DIR}/cpp")
target_compile_options(linestringheights PRIVATE -O2 -Wall -Wextra -fvisibility=hidden)
# Android 15 and newer may use memory pages of 16 KB.
target_link_options(linestringheights PRIVATE "-Wl,-z,max-page-size=16384")
