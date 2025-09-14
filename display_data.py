from datetime import datetime
from typing import Dict, Any, List, Optional, Union
from dataclasses import dataclass, field
from enum import Enum

class NotificationType(Enum):
    """Types of notifications that can be displayed"""
    ACHIEVEMENT = "achievement"
    MILESTONE = "milestone"
    COMBO_START = "combo_start"
    COMBO_TIER_UP = "combo_tier_up"
    COMBO_END = "combo_end"
    SHARE_ACTIVATED = "share_activated"
    EVOLUTION = "evolution"
    ERROR = "error"

@dataclass
class NotificationData:
    """Individual notification that can be displayed to various interfaces"""
    type: NotificationType
    user_id: str
    username: str
    message: str
    timestamp: datetime
    priority: int = 1  # 1=highest (immediate), 5=lowest (background)
    additional_data: Dict[str, Any] = field(default_factory=dict)

@dataclass
class UserStatsData:
    """Real-time user statistics for immediate display"""
    user_id: str
    username: str
    total_sprites: int
    sprites_gained_this_event: int
    current_total_multiplier: float
    sprites_per_second: float
    combo_active: bool
    combo_tier: int
    combo_multiplier: float
    share_active: bool
    share_countdown: int
    upgrade_stones: int
    evolution_level: int
    timestamp: datetime

@dataclass
class GlobalStatsData:
    """Stream-wide statistics for dashboard displays"""
    total_stream_sprites: int
    sprites_per_second_global: float
    active_users_count: int
    likes_per_minute_global: int
    total_users_all_time: int
    combo_users_count: int
    timestamp: datetime

class DisplayDataStructure:
    """
    Centralized data structure for organizing information sent to different interfaces.
    Separates immediate data (0-50ms) from delayed data (50-200ms) for optimal performance.
    """

    def __init__(self):
        # Immediate data (must be available within 50ms for real-time displays)
        self.immediate = {
            'user_stats': {},      # user_id: UserStatsData
            'global_stats': None,  # GlobalStatsData
            'activity_feed': []    # Recent activity for real-time updates
        }

        # Delayed data (can be processed within 200ms for notifications/messages)
        self.delayed = {
            'notifications': [],      # List of NotificationData
            'console_messages': [],   # Formatted console output strings
            'discord_events': [],     # Discord webhook event data
            'performance_metrics': {} # Processing performance data
        }

        self.last_update = datetime.now()

    def update_user_stats(self, user_stats: UserStatsData) -> None:
        """Update immediate user statistics"""
        self.immediate['user_stats'][user_stats.user_id] = user_stats
        self.last_update = datetime.now()

    def update_global_stats(self, global_stats: GlobalStatsData) -> None:
        """Update immediate global statistics"""
        self.immediate['global_stats'] = global_stats
        self.last_update = datetime.now()

    def add_notification(self, notification: NotificationData) -> None:
        """Add a notification to the delayed processing queue"""
        self.delayed['notifications'].append(notification)

    def add_console_message(self, message: str, priority: int = 3) -> None:
        """Add a console message with priority"""
        self.delayed['console_messages'].append({
            'message': message,
            'priority': priority,
            'timestamp': datetime.now()
        })

    def add_discord_event(self, event_data: Dict[str, Any]) -> None:
        """Add Discord webhook event data"""
        self.delayed['discord_events'].append({
            'data': event_data,
            'timestamp': datetime.now()
        })

    def add_activity_update(self, user_id: str, activity_type: str, data: Dict[str, Any]) -> None:
        """Add real-time activity update for immediate processing"""
        activity = {
            'user_id': user_id,
            'type': activity_type,
            'data': data,
            'timestamp': datetime.now()
        }
        self.immediate['activity_feed'].append(activity)

        # Keep only last 100 activities for performance
        if len(self.immediate['activity_feed']) > 100:
            self.immediate['activity_feed'] = self.immediate['activity_feed'][-100:]

    # Interface-specific data formatters

    def get_web_dashboard_data(self) -> Dict[str, Any]:
        """Format data specifically for web dashboard interface"""
        return {
            'immediate': {
                'user_stats': {
                    user_id: {
                        'username': stats.username,
                        'total_sprites': stats.total_sprites,
                        'sprites_gained': stats.sprites_gained_this_event,
                        'multiplier': round(stats.current_total_multiplier, 1),
                        'sprites_per_second': round(stats.sprites_per_second, 1),
                        'combo_active': stats.combo_active,
                        'combo_tier': stats.combo_tier,
                        'share_active': stats.share_active,
                        'share_countdown': stats.share_countdown,
                        'upgrade_stones': stats.upgrade_stones,
                        'evolution_level': stats.evolution_level
                    }
                    for user_id, stats in self.immediate['user_stats'].items()
                },
                'global_stats': {
                    'total_sprites': self.immediate['global_stats'].total_stream_sprites,
                    'sprites_per_second': round(self.immediate['global_stats'].sprites_per_second_global, 1),
                    'active_users': self.immediate['global_stats'].active_users_count,
                    'likes_per_minute': self.immediate['global_stats'].likes_per_minute_global,
                    'combo_users': self.immediate['global_stats'].combo_users_count
                } if self.immediate['global_stats'] else {},
                'recent_activity': self.immediate['activity_feed'][-10:]  # Last 10 activities
            },
            'delayed': {
                'notifications': [
                    {
                        'type': notif.type.value,
                        'username': notif.username,
                        'message': notif.message,
                        'timestamp': notif.timestamp.isoformat(),
                        'priority': notif.priority
                    }
                    for notif in self.delayed['notifications'][-20:]  # Last 20 notifications
                ]
            },
            'meta': {
                'last_update': self.last_update.isoformat(),
                'performance': self.delayed.get('performance_metrics', {})
            }
        }

    def get_discord_data(self) -> List[Dict[str, Any]]:
        """Format data specifically for Discord webhook events"""
        return self.delayed['discord_events'].copy()

    def get_console_data(self) -> List[str]:
        """Format data for console output"""
        # Sort by priority (1=highest priority first)
        sorted_messages = sorted(
            self.delayed['console_messages'],
            key=lambda x: x['priority']
        )
        return [msg['message'] for msg in sorted_messages]

    def get_obs_overlay_data(self) -> Dict[str, Any]:
        """Format data for future OBS overlay integration"""
        # Prepare minimal data structure for overlay display
        top_user = None
        if self.immediate['user_stats']:
            # Get user with highest sprites per second
            top_user = max(
                self.immediate['user_stats'].values(),
                key=lambda x: x.sprites_per_second
            )

        return {
            'global_sprites': self.immediate['global_stats'].total_stream_sprites if self.immediate['global_stats'] else 0,
            'global_sps': round(self.immediate['global_stats'].sprites_per_second_global, 1) if self.immediate['global_stats'] else 0,
            'top_user': {
                'username': top_user.username,
                'sprites_per_second': round(top_user.sprites_per_second, 1),
                'combo_active': top_user.combo_active
            } if top_user else None,
            'active_users': self.immediate['global_stats'].active_users_count if self.immediate['global_stats'] else 0
        }

    def get_immediate_summary(self) -> Dict[str, Any]:
        """Get summary of immediate data for quick access"""
        user_count = len(self.immediate['user_stats'])
        total_sprites = sum(user.total_sprites for user in self.immediate['user_stats'].values())
        combo_users = sum(1 for user in self.immediate['user_stats'].values() if user.combo_active)

        return {
            'active_users': user_count,
            'total_user_sprites': total_sprites,
            'combo_users': combo_users,
            'pending_notifications': len(self.delayed['notifications']),
            'console_messages': len(self.delayed['console_messages']),
            'last_update': self.last_update.isoformat()
        }

    def clear_delayed_data(self) -> None:
        """Clear processed delayed data after interfaces have consumed it"""
        self.delayed['notifications'].clear()
        self.delayed['console_messages'].clear()
        self.delayed['discord_events'].clear()

    def cleanup_old_data(self, max_age_minutes: int = 5) -> None:
        """Remove old data to prevent memory leaks"""
        cutoff_time = datetime.now()

        # Remove old immediate activity data
        self.immediate['activity_feed'] = [
            activity for activity in self.immediate['activity_feed']
            if (cutoff_time - activity['timestamp']).seconds < max_age_minutes * 60
        ]

        # Remove old notifications
        self.delayed['notifications'] = [
            notif for notif in self.delayed['notifications']
            if (cutoff_time - notif.timestamp).seconds < max_age_minutes * 60
        ]

# Global display data instance
display_data = DisplayDataStructure()