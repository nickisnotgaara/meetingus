// Linux screen capture via the XDG desktop portal (GNOME Wayland).
//
// The screenshot CLI fallbacks (gnome-screenshot / scrot / ImageMagick import)
// are not installed on stock GNOME 50, and X11 screen grabbers see a black
// root under Wayland. The portal is the supported path: it captures the full
// screen and returns a URI to the image, without prompting for unsandboxed
// callers. Area selection is drawn by our own Cropper window and cropped from
// this full-screen image.

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';

const execFileAsync = promisify(execFile);

// dbus-python + PyGObject are shipped on Ubuntu/GNOME. The helper keeps one
// D-Bus connection alive (a one-shot gdbus call exits and the portal cancels
// the request) and prints the decoded file path of the screenshot.
const PORTAL_HELPER = String.raw`
import sys, time, urllib.parse
import dbus, dbus.mainloop.glib
from gi.repository import GLib

dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus()
token = "meetingus%d" % int(time.time() * 1000)
opts = dbus.Dictionary({
    "handle_token": dbus.String(token, variant_level=1),
    "modal": dbus.Boolean(True, variant_level=1),
}, signature="sv")
try:
    req = bus.call_blocking(
        "org.freedesktop.portal.Desktop",
        "/org/freedesktop/portal/desktop",
        "org.freedesktop.portal.Screenshot",
        "Screenshot",
        "sa{sv}",
        ("", opts),
        timeout=10,
    )
except Exception as exc:
    print("PORTAL_CALL_FAILED: %s" % exc, file=sys.stderr)
    sys.exit(2)

path = str(req)
loop = GLib.MainLoop()
result = {"code": None, "uri": None}

def on_response(response, results):
    result["code"] = int(response)
    result["uri"] = str(results.get("uri", ""))
    loop.quit()

bus.add_signal_receiver(
    on_response,
    signal_name="Response",
    dbus_interface="org.freedesktop.portal.Request",
    path=path,
)
GLib.timeout_add_seconds(20, lambda: loop.quit())
loop.run()

if result["code"] != 0 or not result["uri"]:
    print("PORTAL_FAILED: code=%s uri=%s" % (result["code"], result["uri"]), file=sys.stderr)
    sys.exit(3)
uri = result["uri"]
parsed = urllib.parse.urlparse(uri)
file_path = urllib.parse.unquote(parsed.path) if parsed.scheme == "file" else uri
print(file_path)
`;

export async function captureLinuxPortalScreenshot(): Promise<string> {
  // Run the helper in its own transient scope when systemd-run is available.
  // A direct child inherits the Electron app's systemd scope, which makes the
  // portal treat it as the Meetingus app and demand a focused-app access dialog
  // (failing when our windows are hidden for the screenshot). A transient
  // run-*.scope has no app id, so the portal returns the image directly.
  const attempts: Array<[string, string[]]> = [
    ['systemd-run', ['--user', '--scope', '--quiet', '--collect', 'python3', '-c', PORTAL_HELPER]],
    ['python3', ['-c', PORTAL_HELPER]],
  ];
  let lastDetail = '';
  for (const [command, args] of attempts) {
    try {
      const result = await execFileAsync(command, args, {
        timeout: 25_000,
        maxBuffer: 64 * 1024,
      });
      const stdout = String(result.stdout || '').trim();
      const filePath = stdout.split('\n').map((l) => l.trim()).filter(Boolean).pop() || '';
      if (filePath && fs.existsSync(filePath)) return filePath;
      lastDetail = `Portal screenshot did not return a file (${command})`;
    } catch (err: any) {
      if (err?.code === 'ENOENT') continue;
      const detail = String(err?.stderr || err?.message || err).trim();
      lastDetail = `Portal screenshot failed (${command})${detail ? `: ${detail}` : ''}`;
    }
  }
  throw new Error(lastDetail || 'Portal screenshot failed');
}
