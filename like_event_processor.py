import asyncio
import time
from datetime import datetime, timedelta
from typing import Dict, Any, Optional, List, Tuple
from dataclasses import dataclass

from config import config
from event_queue import LikeEventData
from display_data import display_data, UserStatsData, NotificationData, NotificationType
from processors import ProcessingResult

class LikesPerMinuteTracker:
    """
    In-memory tracking of likes per minute for combo mode detection.
    Maintains [[likes_count, timestamp], ...] structure per user.
    """

    def __init__(self):
        self.user_likes_tracking: Dict[str, List[List[Any]]] = {}  # user_id: [[likes, time], ...]
        self.last_cleanup = datetime.now()

    def add_like_event(self, user_id: str, likes_count: int, event_time: datetime) -> int:
        """
        Add likes to user's tracking and return current likes per minute.

        Args:
            user_id: User's unique identifier
            likes_count: Number of likes in this event (1-15)
            event_time: When the event occurred

        Returns:
            Current likes per minute for this user
        """
        if user_id not in self.user_likes_tracking:
            self.user_likes_tracking[user_id] = []

        # Add new event
        self.user_likes_tracking[user_id].append([likes_count, event_time])

        # Remove events older than 1 minute
        cutoff_time = event_time - timedelta(minutes=1)
        self.user_likes_tracking[user_id] = [
            event for event in self.user_likes_tracking[user_id]
            if event[1] > cutoff_time
        ]

        # Calculate current likes per minute
        total_likes = sum(event[0] for event in self.user_likes_tracking[user_id])
        return total_likes

    def get_likes_per_minute(self, user_id: str) -> int:
        """Get current likes per minute for user without adding new events"""
        if user_id not in self.user_likes_tracking:
            return 0

        # Clean old events
        cutoff_time = datetime.now() - timedelta(minutes=1)
        self.user_likes_tracking[user_id] = [
            event for event in self.user_likes_tracking[user_id]
            if event[1] > cutoff_time
        ]

        return sum(event[0] for event in self.user_likes_tracking[user_id])

    def cleanup_inactive_users(self, max_idle_minutes: int = 5) -> int:
        """Remove tracking data for users who haven't been active"""
        current_time = datetime.now()
        cutoff_time = current_time - timedelta(minutes=max_idle_minutes)

        inactive_users = []
        for user_id, events in self.user_likes_tracking.items():
            if not events or events[-1][1] < cutoff_time:
                inactive_users.append(user_id)

        for user_id in inactive_users:
            del self.user_likes_tracking[user_id]

        self.last_cleanup = current_time
        return len(inactive_users)

    def get_stats(self) -> Dict[str, Any]:
        """Get tracking statistics for monitoring"""
        total_events = sum(len(events) for events in self.user_likes_tracking.values())
        active_users = len(self.user_likes_tracking)

        return {
            'active_users': active_users,
            'total_tracked_events': total_events,
            'last_cleanup': self.last_cleanup.isoformat()
        }

class SimplifiedUserProfile:
    """
    Simplified user profile class for the new classified system.
    Based on the existing user_profile.py but streamlined for our event processing.
    """

    def __init__(self, user_id: str, username: str, profile_pic: str = "", is_following: bool = False):
        self.user_id = user_id
        self.username = username
        self.profile_pic = profile_pic

        # Current Evolution Stats (reset on evolution)
        self.likes = 0
        self.total_comments = 0
        self.shares = 0

        # Following System
        self.following = is_following
        self.has_followed = is_following  # One-time bonus tracking

        # Timestamps
        self.created_at = datetime.now()
        self.last_event_time = datetime.now()

        # Game Stats
        self.game_stats = SimplifiedGameStats()
        self.achievements = SimplifiedAchievements()

        # Milestone Progress Tracking
        self.milestone_progress = {
            'likes_stones_earned': 0,  # Which tier the user is in (0-100, 100-200, 200-300)
            'likes_in_current_tier': 0  # How many likes in current tier
        }

    def calculate_idle_sprites(self, current_time: datetime) -> Tuple[int, int]:
        """
        Calculate idle sprites since last event using approved formula:
        idle_sprites = seconds_elapsed * base_multiplier * idle_multiplier * follow_multiplier
        """
        # Calculate seconds elapsed (minimum 1 second)
        time_diff = current_time - self.last_event_time
        seconds_elapsed = max(1, int(time_diff.total_seconds()))

        # Get multipliers
        base_multiplier = config.base_idle_multiplier  # From config
        idle_multiplier = self.game_stats.idle_multiplier  # User's purchased upgrades
        follow_multiplier = 2.0 if self.following else 1.0

        # Calculate idle sprites
        idle_sprites = seconds_elapsed * base_multiplier * idle_multiplier * follow_multiplier

        # Update last event time
        self.last_event_time = current_time

        return int(idle_sprites), seconds_elapsed

    def check_like_milestones(self, likes_added: int) -> List[Dict[str, Any]]:
        """
        Check like milestones with approved tier system:
        - Tier 1: Every 100 likes = 1 upgrade stone (up to 100 stones)
        - Tier 2: Every 200 likes = 1 upgrade stone (up to 100 stones)
        - Tier 3: Every 300 likes = 1 upgrade stone (up to 100 stones)
        """
        milestones_reached = []

        # Update user's total likes
        old_likes = self.likes
        self.likes += likes_added

        # Determine which tier the user is in based on stones already earned
        stones_earned = self.milestone_progress['likes_stones_earned']

        if stones_earned < 100:
            # Tier 1: Every 100 likes = 1 stone
            milestone_size = config.likes_milestone_t1  # 100
            tier = 1
        elif stones_earned < 200:
            # Tier 2: Every 200 likes = 1 stone
            milestone_size = config.likes_milestone_t2  # 200
            tier = 2
        else:
            # Tier 3: Every 300 likes = 1 stone
            milestone_size = config.likes_milestone_t3  # 300
            tier = 3

        # Check if we crossed a milestone boundary
        old_milestones = old_likes // milestone_size
        new_milestones = self.likes // milestone_size

        if new_milestones > old_milestones:
            stones_to_award = new_milestones - old_milestones
            self.milestone_progress['likes_stones_earned'] += stones_to_award
            self.game_stats.upgrade_stones += stones_to_award

            milestones_reached.append({
                'type': 'like_milestone',
                'tier': tier,
                'milestone_size': milestone_size,
                'stones_awarded': stones_to_award,
                'total_likes': self.likes,
                'total_stones': self.game_stats.upgrade_stones
            })

        return milestones_reached

class SimplifiedGameStats:
    """Simplified game statistics for the classified system"""

    def __init__(self):
        # Core Currency
        self.sprites_total = 0
        self.upgrade_stones = 0

        # Current Evolution Multipliers (reset on evolution)
        self.like_multiplier = 1.0
        self.idle_multiplier = 0.0  # Starts at 0, needs first upgrade

        # Base Multipliers (persistent, upgraded with evolution stones)
        self.base_like_multiplier = 1.0
        self.base_idle_multiplier = 1.0
        self.base_share_multiplier = 1.0
        self.base_combo_multiplier = 1.0

        # Combo System
        self.combo_mode = False
        self.combo_tier = 0  # 0-3
        self.combo_start_time = None

        # Share System
        self.share_active = False
        self.share_start_time = None
        self.share_duration = 10  # seconds

        # Evolution Tracking
        self.evolution_number = 0

class SimplifiedAchievements:
    """Simplified achievements tracking"""

    def __init__(self):
        # Basic Achievements
        self.first_like = False
        self.followed_streamer = False
        self.first_share = False
        self.first_comment = False

        # Combo Achievements
        self.first_combo_stage_1 = False
        self.first_combo_stage_2 = False
        self.first_combo_stage_3 = False

class LikeEventProcessor:
    """
    Main processor for Like Events using the approved classified system.
    Handles all Like Event game mechanics with proper formula calculations.
    """

    def __init__(self):
        self.likes_tracker = LikesPerMinuteTracker()
        self.user_profiles: Dict[str, SimplifiedUserProfile] = {}

    async def process_like_event(self, event_data: LikeEventData) -> ProcessingResult:
        """
        Process a complete Like Event with all approved game mechanics.

        Args:
            event_data: Structured like event data

        Returns:
            ProcessingResult with all calculated data
        """
        start_time = time.time()

        # 1. Get or create user profile
        user = self._get_or_create_user(event_data)

        # 2. Calculate idle sprites since last event
        idle_sprites, idle_seconds = user.calculate_idle_sprites(event_data.timestamp)
        if idle_sprites > 0:
            user.game_stats.sprites_total += idle_sprites

        # 3. Track likes per minute and get combo status
        likes_per_minute = self.likes_tracker.add_like_event(
            user.user_id, event_data.likes_count, event_data.timestamp
        )

        # 4. Determine combo state using approved formula
        combo_multiplier, combo_tier = self._calculate_combo_state(likes_per_minute)
        combo_activated = self._update_combo_status(user, combo_tier, combo_multiplier, event_data.timestamp)

        # 5. Determine share state (placeholder for now)
        share_multiplier = self._calculate_share_state(user)

        # 6. Calculate sprites using approved formula
        sprites_earned = self._calculate_like_sprites(
            event_data.likes_count, user, combo_multiplier, share_multiplier
        )
        user.game_stats.sprites_total += sprites_earned

        # 7. Check milestones
        milestones = user.check_like_milestones(event_data.likes_count)

        # 8. Check achievements
        achievements = self._check_achievements(user, event_data)

        # 9. Update user stats for immediate display
        await self._update_display_data(user, event_data, sprites_earned, combo_tier, share_multiplier > 1.0)

        processing_time = (time.time() - start_time) * 1000

        return ProcessingResult(
            user_id=user.user_id,
            username=user.username,
            sprites_earned=sprites_earned,
            total_multiplier=self._calculate_total_multiplier(user, combo_multiplier, share_multiplier),
            idle_sprites_earned=idle_sprites,
            combo_activated=combo_activated,
            combo_tier=combo_tier,
            share_active=share_multiplier > 1.0,
            milestones_reached=milestones,
            achievements_unlocked=achievements,
            upgrade_stones_earned=len(milestones) + len(achievements),
            processing_time_ms=processing_time
        )

    def _get_or_create_user(self, event_data: LikeEventData) -> SimplifiedUserProfile:
        """Get existing user or create new profile"""
        if event_data.user_id not in self.user_profiles:
            self.user_profiles[event_data.user_id] = SimplifiedUserProfile(
                user_id=event_data.user_id,
                username=event_data.username,
                profile_pic=event_data.profile_pic,
                is_following=event_data.is_following
            )

            if config.debug_mode:
                print(f"[PROFILE] Created new user profile for {event_data.username}")

        return self.user_profiles[event_data.user_id]

    def _calculate_combo_state(self, likes_per_minute: int) -> Tuple[float, int]:
        """
        Calculate combo multiplier and tier using approved system:
        - Tier 0 (0-99): 1.0x
        - Tier 1 (100-199): 2.0x + evolution bonus
        - Tier 2 (200-299): 2.5x + evolution bonus
        - Tier 3 (300+): 3.0x + evolution bonus
        """
        combo_multiplier, combo_tier = config.get_combo_multiplier_for_likes(likes_per_minute)

        # TODO: Add evolution bonus when evolution system is implemented
        # evolution_bonus = (base_combo_multiplier - 1.0) * 0.5

        return combo_multiplier, combo_tier

    def _calculate_share_state(self, user: SimplifiedUserProfile) -> float:
        """Calculate share multiplier (placeholder for now)"""
        # TODO: Implement share system
        return 1.0

    def _calculate_like_sprites(self, likes_count: int, user: SimplifiedUserProfile,
                               combo_multiplier: float, share_multiplier: float) -> int:
        """
        Calculate sprites using approved formula:
        sprites = likes_count * (base_multiplier * combo_state * share_state * like_multiplier)
        """
        base_multiplier = user.game_stats.base_like_multiplier
        like_multiplier = user.game_stats.like_multiplier

        total_multiplier = base_multiplier * combo_multiplier * share_multiplier * like_multiplier
        sprites = likes_count * total_multiplier

        return int(sprites)

    def _calculate_total_multiplier(self, user: SimplifiedUserProfile,
                                   combo_multiplier: float, share_multiplier: float) -> float:
        """Calculate the total multiplier for display purposes"""
        base_multiplier = user.game_stats.base_like_multiplier
        like_multiplier = user.game_stats.like_multiplier

        return base_multiplier * combo_multiplier * share_multiplier * like_multiplier

    def _update_combo_status(self, user: SimplifiedUserProfile, combo_tier: int,
                           combo_multiplier: float, current_time: datetime) -> bool:
        """Update user's combo status and return if combo was just activated"""
        was_combo = user.game_stats.combo_mode
        was_tier = user.game_stats.combo_tier

        user.game_stats.combo_mode = combo_tier > 0
        user.game_stats.combo_tier = combo_tier

        # Track combo start time
        if user.game_stats.combo_mode and not was_combo:
            user.game_stats.combo_start_time = current_time
            return True  # Combo just activated
        elif not user.game_stats.combo_mode and was_combo:
            user.game_stats.combo_start_time = None

        return False

    def _check_achievements(self, user: SimplifiedUserProfile, event_data: LikeEventData) -> List[str]:
        """Check for achievement unlocks"""
        achievements = []

        # First like achievement
        if not user.achievements.first_like:
            user.achievements.first_like = True
            achievements.append("FIRST LIKE")

        # Following achievement
        if event_data.is_following and not user.achievements.followed_streamer:
            user.achievements.followed_streamer = True
            achievements.append("FOLLOWED STREAMER")

        # Combo achievements
        combo_tier = user.game_stats.combo_tier
        if combo_tier >= 1 and not user.achievements.first_combo_stage_1:
            user.achievements.first_combo_stage_1 = True
            achievements.append("FIRST COMBO STAGE 1")
        if combo_tier >= 2 and not user.achievements.first_combo_stage_2:
            user.achievements.first_combo_stage_2 = True
            achievements.append("FIRST COMBO STAGE 2")
        if combo_tier >= 3 and not user.achievements.first_combo_stage_3:
            user.achievements.first_combo_stage_3 = True
            achievements.append("FIRST COMBO STAGE 3")

        return achievements

    async def _update_display_data(self, user: SimplifiedUserProfile, event_data: LikeEventData,
                                 sprites_earned: int, combo_tier: int, share_active: bool) -> None:
        """Update display data for immediate UI updates"""
        user_stats = UserStatsData(
            user_id=user.user_id,
            username=user.username,
            total_sprites=user.game_stats.sprites_total,
            sprites_gained_this_event=sprites_earned,
            current_total_multiplier=self._calculate_total_multiplier(user,
                config.get_combo_multiplier_for_likes(self.likes_tracker.get_likes_per_minute(user.user_id))[0], 1.0),
            sprites_per_second=0.0,  # TODO: Calculate actual SPS
            combo_active=user.game_stats.combo_mode,
            combo_tier=combo_tier,
            combo_multiplier=config.get_combo_multiplier_for_likes(
                self.likes_tracker.get_likes_per_minute(user.user_id))[0],
            share_active=share_active,
            share_countdown=0,  # TODO: Implement share countdown
            upgrade_stones=user.game_stats.upgrade_stones,
            evolution_level=user.game_stats.evolution_number,
            timestamp=event_data.timestamp
        )

        # Update display data immediately
        display_data.update_user_stats(user_stats)

    def get_processor_stats(self) -> Dict[str, Any]:
        """Get processing statistics for monitoring"""
        likes_stats = self.likes_tracker.get_stats()

        return {
            'active_user_profiles': len(self.user_profiles),
            'likes_tracking': likes_stats,
            'memory_usage_estimate_mb': len(self.user_profiles) * 0.001  # Very rough estimate
        }

    async def cleanup_inactive_data(self) -> Dict[str, int]:
        """Clean up data for inactive users"""
        likes_cleaned = self.likes_tracker.cleanup_inactive_users()

        # TODO: Add user profile cleanup for very inactive users

        return {
            'likes_tracking_cleaned': likes_cleaned,
            'profiles_cleaned': 0
        }

# Global like event processor instance
like_processor = LikeEventProcessor()