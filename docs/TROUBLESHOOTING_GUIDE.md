# Nightscout Desktop Client - Troubleshooting Guide

## Table of Contents
- [Common Issues](#common-issues)
- [Connection Problems](#connection-problems)
- [Performance Issues](#performance-issues)
- [Data Sync Problems](#data-sync-problems)
- [Application Crashes](#application-crashes)
- [Platform-Specific Issues](#platform-specific-issues)
- [Diagnostic Tools](#diagnostic-tools)
- [Getting Help](#getting-help)

## Common Issues

### Application Won't Start

**Symptoms**: Application doesn't launch or crashes immediately

**Solutions**:
1. **Check system requirements** - ensure your OS is supported
2. **Run as administrator** (Windows) or with sudo (Linux) temporarily
3. **Clear application cache**:
   - Windows: Delete `%APPDATA%/nightscout-desktop-client/cache/`
   - macOS: Delete `~/Library/Caches/nightscout-desktop-client/`
   - Linux: Delete `~/.cache/nightscout-desktop-client/`
4. **Reset settings to defaults**:
   - Rename or delete the settings directory (see Setup Guide for locations)
5. **Reinstall the application**

### Settings Not Saving

**Symptoms**: Configuration changes don't persist after restart

**Solutions**:
1. **Check file permissions** - ensure the app can write to its data directory
2. **Run with elevated privileges** temporarily to test
3. **Check disk space** - ensure sufficient space for settings files
4. **Disable antivirus temporarily** to test if it's blocking file writes
5. **Reset settings directory permissions**:
   ```bash
   # Linux/macOS
   chmod -R 755 ~/.config/nightscout-desktop-client/
   
   # Windows (PowerShell as Administrator)
   icacls "%APPDATA%\nightscout-desktop-client" /grant Users:F /T
   ```

### Blank or White Screen

**Symptoms**: Application window shows blank/white screen

**Solutions**:
1. **Force refresh** - Press Ctrl+R (Cmd+R on macOS)
2. **Clear renderer cache** - Press Ctrl+Shift+R (Cmd+Shift+R on macOS)
3. **Disable hardware acceleration**:
   - Add `--disable-gpu` to launch arguments
   - Or disable in Settings → Advanced → Hardware Acceleration
4. **Update graphics drivers**
5. **Check for conflicting software** (screen recorders, overlays)

## Connection Problems

### Cannot Connect to Nightscout

**Symptoms**: "Connection failed" or "Invalid credentials" errors

**Diagnosis Steps**:
1. **Verify Nightscout URL**:
   - Must include `https://` (or `http://` for local instances)
   - No trailing slash
   - Example: `https://yourname.herokuapp.com`

2. **Test URL in browser**:
   - Visit `https://yourname.herokuapp.com/api/v1/status`
   - Should return JSON with status information

3. **Verify API Secret**:
   - Check Nightscout settings for correct API_SECRET
   - Ensure no extra spaces or characters
   - Case-sensitive

**Solutions**:
1. **Check Nightscout instance status**:
   - Visit your Nightscout URL in a browser
   - Ensure it's running and accessible

2. **Verify API settings**:
   - In Nightscout, go to Settings → API
   - Ensure API is enabled
   - Check API_SECRET matches exactly

3. **Test with development mode**:
   - Enable Development Mode in settings
   - This uses mock data to test the app functionality

4. **Check firewall/proxy settings**:
   - Ensure the app can access the internet
   - Configure proxy settings if needed
   - Whitelist the app in firewall

### Intermittent Connection Issues

**Symptoms**: Connection works sometimes but fails randomly

**Solutions**:
1. **Check network stability**:
   - Test with other devices/applications
   - Consider using ethernet instead of WiFi

2. **Adjust sync interval**:
   - Increase interval to reduce API load
   - Settings → Sync → Sync Interval

3. **Enable connection retry**:
   - Settings → Advanced → Enable Automatic Retry
   - Increase retry attempts and delay

4. **Check Nightscout hosting**:
   - Heroku free tier has limitations
   - Consider upgrading hosting plan

## Performance Issues

### Slow Application Performance

**Symptoms**: App is sluggish, high CPU/memory usage

**Diagnosis**:
1. **Check system resources**:
   - Open Task Manager/Activity Monitor
   - Look for high CPU/memory usage
   - Check available disk space

2. **Enable performance monitoring**:
   - Settings → Advanced → Enable Performance Monitoring
   - Check performance metrics in diagnostic panel

**Solutions**:
1. **Optimize sync settings**:
   - Increase sync interval (Settings → Sync)
   - Reduce offline data retention period
   - Disable unnecessary notifications

2. **Clear old data**:
   - Settings → Advanced → Clear Old Data
   - Or manually: Settings → Advanced → Database Maintenance

3. **Disable visual effects**:
   - Settings → Display → Reduce Animations
   - Settings → Display → Disable Transparency

4. **Close other applications**:
   - Free up system resources
   - Especially other Electron apps

### High Memory Usage

**Symptoms**: Application uses excessive RAM

**Solutions**:
1. **Restart the application** regularly
2. **Reduce data retention**:
   - Settings → Sync → Offline Data Retention
   - Set to 24-48 hours instead of longer periods

3. **Disable development mode** if enabled
4. **Clear application cache**:
   - Settings → Advanced → Clear Cache
   - Restart application

5. **Check for memory leaks**:
   - Enable performance monitoring
   - Contact support if memory usage continuously increases

### Slow Database Operations

**Symptoms**: Long delays when viewing data or statistics

**Solutions**:
1. **Optimize database**:
   - Settings → Advanced → Optimize Database
   - This rebuilds indexes and cleans up fragmentation

2. **Reduce data volume**:
   - Clear old data beyond retention period
   - Settings → Advanced → Database Maintenance

3. **Check disk performance**:
   - Ensure SSD is not full (keep 10%+ free space)
   - Run disk cleanup/defragmentation

## Data Sync Problems

### Data Not Syncing

**Symptoms**: New glucose readings or treatments not appearing

**Diagnosis**:
1. **Check connection status** in the app
2. **Verify last sync time** in status bar
3. **Check sync settings** - ensure sync is enabled

**Solutions**:
1. **Force manual sync**:
   - Click sync button or press F5
   - Check for error messages

2. **Check API permissions**:
   - Ensure API_SECRET has read permissions
   - Verify Nightscout API is enabled

3. **Clear sync queue**:
   - Settings → Advanced → Clear Sync Queue
   - This removes stuck sync items

4. **Reset sync state**:
   - Settings → Advanced → Reset Sync State
   - Forces complete re-sync

### Duplicate Data

**Symptoms**: Same glucose readings appear multiple times

**Solutions**:
1. **Clear duplicate entries**:
   - Settings → Advanced → Remove Duplicates
   - This deduplicates based on timestamp and value

2. **Check sync settings**:
   - Ensure only one instance is syncing
   - Disable sync on other devices temporarily

3. **Reset local database**:
   - Settings → Advanced → Reset Local Data
   - **Warning**: This removes all local data

### Missing Historical Data

**Symptoms**: Old glucose readings not visible

**Solutions**:
1. **Extend sync range**:
   - Settings → Sync → Historical Data Range
   - Increase to include desired time period

2. **Force historical sync**:
   - Settings → Advanced → Sync Historical Data
   - This fetches older data from Nightscout

3. **Check Nightscout data**:
   - Verify data exists in your Nightscout instance
   - Some hosting providers may have data retention limits

## Application Crashes

### Frequent Crashes

**Symptoms**: Application closes unexpectedly

**Diagnosis**:
1. **Check crash logs**:
   - Windows: `%APPDATA%/nightscout-desktop-client/logs/`
   - macOS: `~/Library/Logs/nightscout-desktop-client/`
   - Linux: `~/.local/share/nightscout-desktop-client/logs/`

2. **Note crash patterns**:
   - When does it crash? (startup, sync, specific actions)
   - Error messages displayed

**Solutions**:
1. **Update the application** to the latest version
2. **Disable hardware acceleration**:
   - Settings → Advanced → Disable Hardware Acceleration

3. **Run in safe mode**:
   - Launch with `--safe-mode` flag
   - This disables plugins and advanced features

4. **Check system compatibility**:
   - Update operating system
   - Update graphics drivers
   - Check for conflicting software

5. **Reset to defaults**:
   - Backup settings first
   - Delete settings directory
   - Reconfigure application

### Crash on Startup

**Symptoms**: Application crashes immediately when launched

**Solutions**:
1. **Check system requirements** - ensure OS compatibility
2. **Run compatibility troubleshooter** (Windows)
3. **Launch from terminal** to see error messages:
   ```bash
   # Windows
   "C:\Program Files\Nightscout Desktop Client\nightscout-desktop-client.exe"
   
   # macOS
   /Applications/Nightscout\ Desktop\ Client.app/Contents/MacOS/nightscout-desktop-client
   
   # Linux
   ./nightscout-desktop-client
   ```

4. **Clear all application data**:
   - Delete settings, cache, and data directories
   - Reinstall application

## Platform-Specific Issues

### Windows Issues

**Windows Defender/Antivirus Blocking**:
- Add application to antivirus exclusions
- Temporarily disable real-time protection to test

**Permission Issues**:
- Run as administrator once to set up permissions
- Check User Account Control (UAC) settings

**DLL Missing Errors**:
- Install Visual C++ Redistributable
- Update Windows to latest version

### macOS Issues

**"App is damaged" Error**:
```bash
# Remove quarantine attribute
sudo xattr -rd com.apple.quarantine /Applications/Nightscout\ Desktop\ Client.app
```

**Gatekeeper Blocking**:
- System Preferences → Security & Privacy
- Click "Open Anyway" for the blocked app

**Permission Requests**:
- Grant requested permissions for keychain access
- Allow network connections when prompted

### Linux Issues

**Missing Dependencies**:
```bash
# Ubuntu/Debian
sudo apt-get install libgtk-3-0 libxss1 libasound2

# CentOS/RHEL
sudo yum install gtk3 libXScrnSaver alsa-lib

# Arch Linux
sudo pacman -S gtk3 libxss alsa-lib
```

**AppImage Won't Run**:
```bash
# Make executable
chmod +x nightscout-desktop-client.AppImage

# Install FUSE if needed
sudo apt-get install fuse
```

## Diagnostic Tools

### Built-in Diagnostics

1. **Diagnostic Panel**:
   - Help → Diagnostics
   - Shows system info, connection status, performance metrics

2. **Connection Test**:
   - Settings → Connection → Test Connection
   - Validates Nightscout connectivity

3. **Performance Monitor**:
   - Settings → Advanced → Performance Monitoring
   - Real-time performance metrics

4. **Log Viewer**:
   - Help → View Logs
   - Shows application logs and errors

### Manual Diagnostics

1. **Check log files** for error messages
2. **Test network connectivity**:
   ```bash
   # Test Nightscout connectivity
   curl -I https://yourname.herokuapp.com/api/v1/status
   ```

3. **Check system resources**:
   - Task Manager (Windows)
   - Activity Monitor (macOS)
   - htop/top (Linux)

### Collecting Diagnostic Information

When reporting issues, include:
1. **Application version** (Help → About)
2. **Operating system** and version
3. **Error messages** (exact text)
4. **Log files** (recent entries)
5. **Steps to reproduce** the issue
6. **Screenshots** if applicable

## Getting Help

### Self-Help Resources

1. **Documentation**:
   - [Setup Guide](SETUP_GUIDE.md)
   - [Configuration Guide](CONFIGURATION_GUIDE.md)
   - [User Manual](USER_MANUAL.md)

2. **FAQ**: Check frequently asked questions
3. **Community Forums**: Search existing discussions
4. **Video Tutorials**: Step-by-step guides

### Contacting Support

**Before contacting support**:
1. Try the solutions in this guide
2. Check if the issue is already reported
3. Gather diagnostic information

**How to contact**:
1. **GitHub Issues**: For bugs and feature requests
2. **Community Forum**: For general questions
3. **Email Support**: For urgent issues (if available)

**Information to include**:
- Application version
- Operating system
- Detailed problem description
- Steps to reproduce
- Error messages
- Log files (if requested)
- Screenshots (if helpful)

### Emergency Procedures

**If you lose access to your glucose data**:
1. **Don't panic** - data is likely still in Nightscout
2. **Check Nightscout directly** in your browser
3. **Try development mode** to verify app functionality
4. **Contact support immediately** if Nightscout data is also missing

**If the app won't start before an important event**:
1. **Use Nightscout web interface** as backup
2. **Try safe mode launch**
3. **Use mobile Nightscout app** as alternative
4. **Reinstall application** if time permits

Remember: Your glucose data safety is the top priority. Always ensure you have access to your Nightscout instance as a backup.