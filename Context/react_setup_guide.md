# Chibii Galaxy React Dashboard Setup

## Quick Start

### 1. Install FastAPI Dependencies
```bash
pip install -r requirements_web.txt
```

### 2. Test Web Server
```bash
python web_server.py
```
Visit: http://127.0.0.1:8000 to see API endpoints

### 3. Test Full Integration
```bash
python launch_with_dashboard.py
```

## React Dashboard Setup

### 1. Install Node.js
Download from: https://nodejs.org/ (LTS version)

### 2. Create React App
```bash
cd react-dashboard
npx create-react-app chibii-galaxy-dashboard
cd chibii-galaxy-dashboard
```

### 3. Install Additional Dependencies
```bash
npm install socket.io-client axios recharts lucide-react
```

### 4. Start React Development
```bash
npm start
```
React app will run on: http://localhost:3000

## API Endpoints

- **Status**: GET /api/status
- **Global Stats**: GET /api/global-stats  
- **User Data**: GET /api/user/{user_id}
- **Leaderboard**: GET /api/leaderboard
- **WebSocket**: ws://127.0.0.1:8000/ws

## WebSocket Events

The React app will receive real-time events:

```javascript
// Example event types
{
  "type": "like_event",
  "user_name": "username",
  "likes_count": 5,
  "total_sprites": 150.5,
  "multiplier": 2.5,
  "combo_active": true
}

{
  "type": "follow_event", 
  "user_name": "username",
  "idle_multiplier_old": 1.0,
  "idle_multiplier_new": 2.0
}

{
  "type": "comment_event",
  "user_name": "username", 
  "comment_text": "Hello!",
  "is_command": false
}
```

## File Structure
```
Stream/
├── main.py                    # TikTok game handler (unchanged)
├── web_server.py             # FastAPI server with WebSocket
├── launch_with_dashboard.py  # Launch both services
├── requirements_web.txt      # Web dependencies
└── react-dashboard/          # React app folder (to be created)
    └── chibii-galaxy-dashboard/
        ├── src/
        ├── public/
        └── package.json
```

## Next Steps

1. Run `python launch_with_dashboard.py` to test the backend
2. Create the React app following steps above
3. Connect React to WebSocket at `ws://127.0.0.1:8000/ws`
4. Build dashboard components for real-time monitoring