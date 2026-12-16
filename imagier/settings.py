"""The few settings you are most likely to change. Edit, save, and restart the server.

When the app is hosted online, the settings below that read the environment are set in the
host's dashboard instead (see docs/hosting.md).
"""

import os

MODEL = "claude-sonnet-5-5"  # the Claude model that writes cards; "claude-haiku-5-5" is cheaper
EFFORT = "medium"  # how hard Claude works on each request: "low", "medium" or "high"
TRANSLATE_TO = "English"  # language of translations and pronunciation tips, e.g. "Chinese (Simplified)"
# TODO(prototype): put your email here; Wikimedia asks apps to say who they are
CONTACT = os.environ.get("IMAGIER_CONTACT", "your-email@example.com")
PORT = int(os.environ.get("PORT", 8321))  # the app opens at http://localhost:8321; hosts set PORT themselves

# Online only. A host that runs the app for the internet sets IMAGIER_HOSTED=1 (the Dockerfile does),
# and then the app refuses to start without a password, so nobody else can spend your Claude credits.
HOSTED = os.environ.get("IMAGIER_HOSTED") == "1"
APP_PASSWORD = os.environ.get("APP_PASSWORD", "")
