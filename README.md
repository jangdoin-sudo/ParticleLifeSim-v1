# 🌟 Particle Life Simulator

A modularized React implementation of a Particle Life simulation using Canvas and Tailwind CSS. Watch particles interact with each other following simple rules of attraction and repulsion, creating complex emergent behaviors.

![Version](https://img.shields.io/badge/version-1.4.7-blue.svg)
![License](https://img.shields.io/badge/license-MIT-green.svg)

🌐 **[Live Demo](https://jangdoin-sudo.github.io/ParticleLifeSim-v1/)** | 📖 **[Deployment Guide](./DEPLOYMENT.md)** | 🚀 **[GitHub Pages Setup](./GITHUB_PAGES_SETUP.md)**

## ✨ Features

- **Interactive Particle Simulation**: Real-time particle physics simulation with customizable rules
- **Dynamic Color System**: 8 different particle types with distinct colors and interaction rules
- **Performance Optimized**: Canvas-based rendering for smooth 60+ FPS performance
- **Responsive UI**: Beautiful Tailwind CSS interface that works on all devices
- **Customizable Parameters**: Adjust friction, attraction/repulsion, and other physics parameters
- **Control Panel**: Easy-to-use controls for simulation parameters
- **Background Music**: Optional BGM player for ambient experience
- **Gallery View**: Browse and load pre-configured simulation states
- **Automatic Deployment**: GitHub Actions CI/CD for automatic GitHub Pages deployment

## 🚀 Quick Start

### Prerequisites

- Node.js (v16 or higher)
- npm or yarn

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/ParticleLifeSim.git
cd ParticleLifeSim-v1\ 1.4.7

# Install dependencies
npm install

# Install workspace dependencies
npm install --prefix frontend
npm install --prefix backend
```

### Development

```bash
# Run frontend and backend concurrently
npm run dev

# Or run them separately
npm run dev-frontend  # Frontend development server (Vite) - http://localhost:5173
npm run dev-backend   # Backend server - http://localhost:3000
```

### Production Build

```bash
# Build frontend
npm run build --prefix frontend

# Build backend
npm run build --prefix backend
```

### Docker Deployment

```bash
# Build Docker image
docker build -t particle-life-sim .

# Run container
docker run -p 3000:3000 -p 5173:5173 particle-life-sim
```

## 🌐 GitHub Pages Deployment

This project includes automatic GitHub Pages deployment via GitHub Actions.

### Quick Setup

1. **GitHub Settings** → **Pages** → Select "Deploy from a branch"
2. **Wait for deployment** (GitHub Actions automatically handles build & deploy)
3. **Access your site**: `https://yourusername.github.io/ParticleLifeSim-v1/`

### How It Works

- **Trigger**: Every push to `main` branch
- **Build**: Automatically builds frontend
- **Deploy**: Deploys to `gh-pages` branch
- **Result**: Live on GitHub Pages in 2-3 minutes

For detailed setup instructions, see [GITHUB_PAGES_SETUP.md](./GITHUB_PAGES_SETUP.md)

**Workflows:**
- 🚀 `deploy.yml` - Automatic GitHub Pages deployment
- 🧪 `build-test.yml` - Build verification on PR/push

## 📁 Project Structure

```
ParticleLifeSim/
├── .github/
│   └── workflows/               # GitHub Actions CI/CD
│       ├── deploy.yml           # Automatic GitHub Pages deployment
│       └── build-test.yml       # Build verification
├── frontend/                    # React + Vite application
│   ├── components/
│   │   ├── SimulationCanvas.tsx # Main particle simulation canvas
│   │   ├── ControlPanel.tsx     # Parameter controls
│   │   ├── Toolbar.tsx          # Toolbar controls
│   │   ├── Gallery.tsx          # Preset gallery
│   │   ├── BgmPlayer.tsx        # Background music player
│   │   ├── CameraControl.ts     # Camera/view controls
│   │   ├── Creature.ts          # Particle entity class
│   │   ├── FishBackground.tsx   # Animated background
│   │   ├── OpeningScreen.tsx    # Welcome screen
│   │   └── UiIcons.tsx          # UI icon components
│   ├── public/
│   │   ├── firebase-config.json.example  # Firebase config template
│   │   └── ...
│   ├── App.tsx                  # Main app component
│   ├── index.tsx                # Entry point
│   └── package.json
├── backend/                     # Express server (optional)
│   ├── server.js
│   └── package.json
├── Dockerfile                   # Docker configuration
├── package.json                 # Root package.json
└── README.md                    # This file
```

## 🎮 How to Use

1. **Launch the Application**: Open http://localhost:5173 in your browser
2. **Control Particles**: Use the Control Panel to adjust:
   - **Number of Particles**: Add or remove particles
   - **Attraction/Repulsion Rules**: Define how different particle types interact
   - **Friction**: Control particle movement smoothness
   - **Force Radius**: Adjust interaction range
   - **Force Factor**: Scale interaction strength

3. **Simulation Controls**:
   - **Play/Pause**: Control the simulation
   - **Clear**: Reset all particles
   - **Reset**: Return to initial state

4. **Gallery**: Load pre-configured particle arrangements

5. **Background Music**: Optional ambient music (if configured)

## 🔧 Configuration

### Firebase Setup (Optional)

If you want to enable analytics and data persistence:

1. Copy `firebase-config.json.example` to `firebase-config.json`
2. Add your Firebase credentials
3. Update the path in your component imports

```bash
cp frontend/public/firebase-config.json.example frontend/public/firebase-config.json
```

Then update it with your Firebase project credentials:

```json
{
  "apiKey": "YOUR_API_KEY",
  "authDomain": "YOUR_PROJECT.firebaseapp.com",
  "databaseURL": "https://YOUR_PROJECT.firebaseio.com",
  "projectId": "YOUR_PROJECT",
  "storageBucket": "YOUR_PROJECT.appspot.com",
  "messagingSenderId": "YOUR_SENDER_ID",
  "appId": "YOUR_APP_ID"
}
```

## 📊 Physics Engine

The particle simulation is based on simple attraction and repulsion rules:

- Each particle type has interaction rules with other types
- Particles are attracted or repelled based on distance and force parameters
- Friction affects how quickly particles slow down
- The force radius determines the maximum distance for interactions

## 🛠️ Technology Stack

- **Frontend**: React 18+ with TypeScript
- **Build Tool**: Vite
- **Styling**: Tailwind CSS
- **Graphics**: HTML5 Canvas
- **Backend**: Express.js (optional)
- **Deployment**: Docker, GitHub Pages

## 📝 Browser Compatibility

- Chrome/Chromium (recommended)
- Firefox
- Safari
- Edge
- Mobile browsers (iOS Safari, Chrome Mobile)

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙏 Acknowledgments

- Based on the concept of Particle Life / Lenia
- Thanks to the React and Tailwind CSS communities
- Inspired by complexity science and emergent behavior

## 📮 Support

If you encounter any issues or have suggestions, please:

1. Check the [GitHub Issues](https://github.com/yourusername/ParticleLifeSim/issues)
2. Create a new issue with details about your problem
3. Include screenshots or videos if possible

## 🔗 Links

- **Live Demo**: [Deploy to your domain]
- **Repository**: [GitHub URL]
- **Issues**: [GitHub Issues]

---

**Made with ❤️ by the Particle Life Community**

v1.4.7
