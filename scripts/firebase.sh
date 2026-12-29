#!/bin/sh
# Firebase's emulators need Java. Uses JAVA_HOME if set, otherwise Homebrew's Java 17.
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17}"
export PATH="$JAVA_HOME/bin:$PATH"
exec npx firebase "$@"
