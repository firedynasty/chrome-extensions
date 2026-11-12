# YT Controls

Load this folder as an unpacked extension at `chrome://extensions`, then click
the YT Controls toolbar icon on a YouTube video to show or hide its control bar.

Click **Transcript 50/50** to open YouTube's transcript and give the video and
transcript equal widths. Search, timestamp clicks, and playback highlighting
continue to use YouTube's native transcript. The transcript scrolls within a
taller panel, and the control bar spans both columns.

Click the button again to restore YouTube's normal layout. Closing the
transcript, hiding the control bar, or navigating to another video also clears
the split. The split needs a window at least 900 CSS pixels wide and exits in
full screen or when the window becomes narrower. Starting it in theater mode
switches to the standard player; turning the split off restores theater mode.

After updating the extension, reload it at `chrome://extensions` and refresh
the YouTube tab to load the new controls.
