# Nightscout Desktop Client - Setup Guide

## Table of Contents
- [System Requirements](#system-requirements)
- [Installation](#installation)
- [Initial Configuration](#initial-configuration)
- [Development Setup](#development-setup)
- [Building from Source](#building-from-source)
- [Troubleshooting](#troubleshooting)

## System Requirements

### Minimum Requirements
- **Operating System**: Windows 10, macOS 10.14, or Ubuntu 18.04+
- **RAM**: 4GB minimum, 8GB recommended
- **Storage**: 500MB free space
- **Network**: Internet connection for Nightscout API access

### Recommended Requirements
- **RAM**: 8GB or more
- **Storage**: 1GB free space for data caching
- **Display**: 1920x1080 resolution or higher

## Installation

### Pre-built Releases

1. **Download the latest release** from the [GitHub Releases page](https://github.com/your-repo/nightscout-desktop-client/releases)

2. **Install the application**:
   - **Windows**: Run the `.exe` installer and follow the setup wizard
   - **macOS**: Open the `.dmg` file and drag the app to Applications folder
   - **Linux**: Install the `.AppImage`, `.deb`, or `.rpm` package

3. **Launch the application** from your applications menu or desktop shortcut

### Package Managers

#### Windows (Chocolatey)
```powershell
choco install nightscout-desktop-client
```

#### macOS (Homebrew)
```bash
brew install --cask nightscout-desktop-client
```

#### Linux (Snap)
```bash
sudo snap install nightscout-desktop-client
```

## Initial Configuration

### First Launch Setup

1. **Launch the application** - you'll be greeted with the setup wizard

2. **Configure Nightscout Connection**:
   - Enter your Nightscout URL (e.g., `https://yourname.herokuapp.com`)
   - Enter your API Secret (found in your Nightscout settings)
   - Click "Test Connection" to verify

3. **Choose Display Units**:
   - Select mg/dL or mmol/L based on your preference
   - This can be changed later in settings

4. **Set Sync Preferences**:
   - Choose sync interval (1-60 minutes, default: 5 minutes)
   - Enable/disable notifications
   - Configure offline data retention (24-168 hours, default: 48 hours)

5. **Complete Setup** - click "Finish" to start using the application

### Manual Configuration

If you prefer to configure manually or need to update settings:

1. **Open Settings** (Ctrl/Cmd + ,)
2. **Navigate to Connection tab**:
   - Nightscout URL: Your complete Nightscout instance URL
   - API Secret: Your Nightscout API secret key
   - Development Mode: Enable for testing with mock data

3. **Configure Display preferences**:
   - Units: mg/dL or mmol/L
   - Theme: Light, Dark, or System
   - Time format: 12-hour or 24-hour

4. **Set Sync options**:
   - Sync interval: How often to fetch new data
   - Offline retention: How long to keep data locally
   - Auto-start: Launch app on system startup

## Development Setup

### Prerequisites

- **Node.js**: Version 18.0 or higher
- **npm**: Version 8.0 or higher (comes with Node.js)
- **Git**: For cloning the repository

### Clone and Install

```bash
# Clone the repository
git clone https://github.com/your-repo/nightscout-desktop-client.git
cd nightscout-desktop-client

# Install dependencies
npm install

# Start development server
npm run dev
```

### Development Commands

```bash
# Start development with hot reload
npm run dev

# Run tests
npm test

# Run integration tests
npm run test:integration

# Run performance tests
npm run test:performance

# Build for production
npm run build

# Package for distribution
npm run package
```

### Development Mode Features

Enable development mode in settings to access:
- **Mock API**: Generates realistic glucose data for testing
- **Debug Tools**: Additional logging and diagnostic information
- **Performance Monitoring**: Real-time performance metrics
- **Hot Reload**: Automatic app restart on code changes

## Building from Source

### Build Requirements

- All development prerequisites
- Platform-specific build tools:
  - **Windows**: Visual Studio Build Tools or Visual Studio Community
  - **macOS**: Xcode Command Line Tools
  - **Linux**: build-essential package

### Build Process

```bash
# Install dependencies
npm install

# Build the application
npm run build

# Create distributable packages
npm run package

# Create installers (platform-specific)
npm run make
```

### Build Outputs

Built applications will be in the `dist/` directory:
- **Windows**: `.exe` installer and portable `.exe`
- **macOS**: `.dmg` disk image and `.app` bundle
- **Linux**: `.AppImage`, `.deb`, and `.rpm` packages

### Cross-Platform Building

To build for other platforms (requires Docker):

```bash
# Build for all platforms
npm run package:all

# Build for specific platform
npm run package:windows
npm run package:mac
npm run package:linux
```

## Configuration Files

### Application Settings

Settings are stored in platform-specific locations:
- **Windows**: `%APPDATA%/nightscout-desktop-client/`
- **macOS**: `~/Library/Application Support/nightscout-desktop-client/`
- **Linux**: `~/.config/nightscout-desktop-client/`

### Database Location

Local data is stored in:
- **Windows**: `%APPDATA%/nightscout-desktop-client/data/`
- **macOS**: `~/Library/Application Support/nightscout-desktop-client/data/`
- **Linux**: `~/.local/share/nightscout-desktop-client/data/`

### Log Files

Application logs are stored in:
- **Windows**: `%APPDATA%/nightscout-desktop-client/logs/`
- **macOS**: `~/Library/Logs/nightscout-desktop-client/`
- **Linux**: `~/.local/share/nightscout-desktop-client/logs/`

## Security Considerations

### API Secret Storage

- API secrets are encrypted using the operating system's secure storage
- Encryption keys are managed by the OS keychain/credential manager
- No sensitive data is stored in plain text

### Network Security

- All API communications use HTTPS
- Certificate validation is enforced
- No data is transmitted to third parties

### Data Privacy

- All glucose data is stored locally on your device
- No analytics or telemetry data is collected
- You have full control over your data

## Performance Optimization

### System Optimization

1. **Close unnecessary applications** to free up system resources
2. **Ensure stable internet connection** for reliable sync
3. **Keep sufficient disk space** (at least 1GB free)
4. **Update your operating system** for best performance

### Application Optimization

1. **Adjust sync interval** based on your needs (longer intervals use less resources)
2. **Reduce offline retention** if storage is limited
3. **Enable lazy loading** in advanced settings for faster startup
4. **Use development mode** only when necessary (uses more resources)

### Database Maintenance

The application automatically:
- Cleans up old data based on retention settings
- Optimizes database performance
- Manages storage usage

Manual maintenance (if needed):
1. Open Settings → Advanced
2. Click "Optimize Database"
3. Restart the application

## Backup and Restore

### Backup Your Data

1. **Settings Backup**:
   - Go to Settings → Advanced
   - Click "Export Settings"
   - Save the configuration file

2. **Data Backup**:
   - Close the application
   - Copy the entire data directory (see Configuration Files section)

### Restore Your Data

1. **Settings Restore**:
   - Go to Settings → Advanced
   - Click "Import Settings"
   - Select your backup file

2. **Data Restore**:
   - Close the application
   - Replace the data directory with your backup
   - Restart the application

## Updating the Application

### Automatic Updates

The application checks for updates automatically and will notify you when a new version is available.

### Manual Updates

1. Download the latest version from the releases page
2. Install over the existing installation
3. Your settings and data will be preserved

### Update Troubleshooting

If you encounter issues after updating:
1. Restart the application
2. Check the logs for error messages
3. Try resetting settings to defaults
4. Contact support if issues persist

## Next Steps

- [Configuration Guide](CONFIGURATION_GUIDE.md) - Detailed configuration options
- [Troubleshooting Guide](TROUBLESHOOTING_GUIDE.md) - Common issues and solutions
- [User Manual](USER_MANUAL.md) - Complete feature documentation
- [API Documentation](API_DOCUMENTATION.md) - For developers and integrations