# Google Chat for Desktop

An unofficial desktop app for [Google Chat](https://chat.google.com), built with [Electron](https://www.electronjs.org).

This project continues the original
[google-chat-electron](https://github.com/ankurk91/google-chat-electron), which is no longer maintained.

**[Download the latest version](https://github.com/jpansy/google-chat-electron/releases/latest)**

## Which file do I need?

| System                      | File ending         |
|:----------------------------|:--------------------|
| Mac with Apple Silicon (M1 or newer) | `darwin-arm64.dmg` |
| Mac with Intel processor    | `darwin-x64.dmg`    |
| Windows (64-bit)            | `.exe`              |
| Debian or Ubuntu (64-bit)   | `_amd64.deb`        |

The Mac version needs macOS 13 or newer.
Only the Mac version is actively maintained. The Windows and Linux versions are built automatically but not tested.

## Install

### Mac

1. Download and open the `.dmg` file for your Mac.
2. Drag `google-chat-electron` onto the **Applications** folder.
3. Open the app. macOS blocks it the first time, because it is not notarized by Apple. Close the message.
4. Open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. Confirm with your password.
5. Sign in with your Google account.

You only need steps 3 and 4 after installing or updating the app.

### Windows

Download the `.exe` file and run it.

### Debian and Ubuntu

Download the `.deb` file and install it. Replace the path with your own:

```bash
sudo apt install ./Downloads/google-chat-electron_VERSION_amd64.deb
```

## Features

- Tray icon and dock badge that show when you have unread messages
- Desktop notifications
- Keeps running in the background when you close the window
- Can start when you log in
- Opens external links in your default browser
- Remembers the window size and position
- Mac: turns selected text into a Things to-do, with a link back to the message (see below)

## Things integration (Mac)

If you use [Things](https://culturedcode.com/things/), you can turn a chat message into a to-do:

1. Select text in a message.
2. Press **⌘⇧T**, choose **Edit → Add Selection to Things**, or right-click and choose **Add Selection to Things**.
3. The Things Quick Entry window opens, already filled in:
   - **Title**: `Chat: Space name / Sender - Text` in spaces, `Chat: Sender - Text` in direct messages.
     Titles longer than 70 characters are cut and end in `...`.
   - **Notes**: the full selected text, followed by a link back to the message

Things' own *Quick Entry with Autofill* shortcut only works in a few apps (Mail, Safari, Finder), so the app opens
Quick Entry through the [Things URL scheme](https://culturedcode.com/things/support/articles/2803573/) instead.
Things must be installed. If the link to the exact message can't be found, the to-do links to the open conversation instead.

## Updates

The app looks for new versions at startup and once a day. When there is one, it offers to open the download page.
It does not install updates by itself.

- Check now: **Help → Check For Updates**
- Turn automatic checks on or off: **Preferences → Auto check for Updates**

## Uninstall

Sign out and quit the app first (**File → Sign Out**, then **File → Quit**).

- **Mac:** Move the app to the Trash.
- **Windows:** Uninstall it in the Windows settings.
- **Debian and Ubuntu:** Run this command. It also deletes the app's settings:

  ```bash
  sudo apt remove --purge google-chat-electron
  ```

## Build it yourself

You need Node.js 24 or newer and pnpm 10.

```bash
git clone https://github.com/jpansy/google-chat-electron.git
cd google-chat-electron
pnpm install
npm start
```

To package the app, run one of these. The result is in the `dist` folder.

| System              | Command                |
|:--------------------|:-----------------------|
| Mac (Apple Silicon) | `npm run pack:mac-arm` |
| Mac (Intel)         | `npm run pack:mac`     |
| Windows             | `npm run pack:windows` |
| Linux               | `npm run pack:linux`   |

## Credits

Thanks to [@ankurk91](https://github.com/ankurk91/google-chat-electron),
[@robyf](https://github.com/robyf/google-chat-linux),
[@squalou](https://github.com/squalou/google-chat-linux),
alescdb and all other contributors.

## Disclaimer

This app is not made or endorsed by Google. It shows the normal Google Chat website in its own window.
All rights to Google Chat belong to Google.

## License

[GNU GPLv3](LICENSE.txt)
