# Your MySQL login. Put the password here on your own computer, or set FIXTRACK_PASSWORD.
import os

HOST = os.environ.get("FIXTRACK_HOST", "localhost")
PORT = int(os.environ.get("FIXTRACK_PORT", 3306))
USER = os.environ.get("FIXTRACK_USER", "root")
PASSWORD = os.environ.get("FIXTRACK_PASSWORD", "")
DATABASE = "fixtrack"
