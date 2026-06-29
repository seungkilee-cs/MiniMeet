#!/usr/bin/env python3
"""
PreToolUse hook: blocks file operations on paths outside the repo directory.
Receives hook input JSON on stdin, outputs permission decision JSON on stdout.
"""
import sys
import json

REPO = '/Users/lsk-sphere/Workspace/seungkilee-cs/MiniMeet'

def main():
    data = json.load(sys.stdin)
    tool_input = data.get('tool_input', {})

    # Extract path from whichever field the tool uses
    path = (
        tool_input.get('file_path') or
        tool_input.get('path') or
        ''
    )

    # Only block absolute paths that fall outside the repo
    if path and path.startswith('/') and not path.startswith(REPO):
        result = {
            'hookSpecificOutput': {
                'hookEventName': 'PreToolUse',
                'permissionDecision': 'deny',
                'permissionDecisionReason': f'Sandbox: {path} is outside repo {REPO}'
            }
        }
    else:
        result = {
            'hookSpecificOutput': {
                'hookEventName': 'PreToolUse',
                'permissionDecision': 'allow'
            }
        }

    print(json.dumps(result))

if __name__ == '__main__':
    main()
