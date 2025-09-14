import asyncio
import time
from datetime import datetime, timedelta
from typing import Dict, Any, Optional, List, Tuple
from dataclasses import dataclass
from config import config
from display_data import (
    DisplayDataStructure, UserStatsData, GlobalStatsData,
    NotificationData, NotificationType, display_data
)
from event_queue import LikeEventData

@dataclass
class ProcessingResult:
    """Result of event processing with all calculated data"""
    user_id: str
    username: str
    sprites_earned: int
    total_multiplier: float
    idle_sprites_earned: int
    combo_activated: bool
    combo_tier: int
    share_active: bool
    milestones_reached: List[Dict[str, Any]]
    achievements_unlocked: List[str]
    upgrade_stones_earned: int
    processing_time_ms: float

class ImmediateProcessor:
    """
    Handles immediate processing for real-time UI updates (0-50ms target).
    Only calculates essential data needed for instant display updates.
    """

    def __init__(self):
        self.user_cache = {}  # Basic user data cache for immediate access

    async def process_immediate_data(self, event_data: LikeEventData, user_profile) -> UserStatsData:
        """
        Process immediate data that must be available for real-time UI updates.
        Target: Complete within 50ms
        """
        start_time = time.time()

        # Calculate sprites earned from this event
        sprites_earned = self._calculate_like_sprites(event_data, user_profile)

        # Get current multiplier information
        total_multiplier = self._get_current_total_multiplier(user_profile, event_data.timestamp)

        # Calculate current sprites per second (simplified calculation)
        sprites_per_second = self._calculate_current_sps(user_profile)

        # Determine combo status
        combo_active, combo_tier = self._get_combo_status(user_profile)

        # Get share status
        share_active, share_countdown = self._get_share_status(user_profile)

        # Create immediate user stats data
        user_stats = UserStatsData(
            user_id=event_data.user_id,
            username=event_data.username,
            total_sprites=user_profile.game_stats.Sprites_Total,
            sprites_gained_this_event=sprites_earned,
            current_total_multiplier=total_multiplier,
            sprites_per_second=sprites_per_second,
            combo_active=combo_active,
            combo_tier=combo_tier,
            combo_multiplier=self._get_combo_multiplier(combo_tier),
            share_active=share_active,
            share_countdown=share_countdown,
            upgrade_stones=user_profile.game_stats.UpgradeStones,
            evolution_level=user_profile.game_stats.evolution_number,
            timestamp=event_data.timestamp
        )

        processing_time = (time.time() - start_time) * 1000

        if config.debug_mode and processing_time > 50:
            print(f"⚠️ [IMMEDIATE] Slow processing: {processing_time:.1f}ms for {event_data.username}")

        return user_stats

    def _calculate_like_sprites(self, event_data: LikeEventData, user_profile) -> int:
        """Calculate sprites earned from likes - IMMEDIATE calculation only"""
        # This will need approval for the exact formula
        # Basic calculation: likes_count * current_multiplier
        base_multiplier = config.base_like_multiplier
        like_multiplier = user_profile.game_stats.LikeMultiplier

        # Simplified immediate calculation (full calculation in secondary processor)
        sprites = event_data.likes_count * base_multiplier * like_multiplier
        return int(sprites)

    def _get_current_total_multiplier(self, user_profile, current_time) -> float:
        """Get current total multiplier - immediate calculation"""
        # Simplified calculation for immediate display
        base_multiplier = config.base_like_multiplier
        like_multiplier = user_profile.game_stats.LikeMultiplier

        # TODO: Add combo and share multipliers (needs game mechanic approval)
        total_multiplier = base_multiplier * like_multiplier

        return round(total_multiplier, 1)

    def _calculate_current_sps(self, user_profile) -> float:
        """Calculate current sprites per second for user"""
        # Simplified calculation - full calculation in secondary processor
        if hasattr(user_profile, 'stream_activity'):
            return user_profile.stream_activity.get_sprites_per_second()
        return 0.0

    def _get_combo_status(self, user_profile) -> Tuple[bool, int]:
        """Get current combo status"""
        combo_active = getattr(user_profile.game_stats, 'Combo_mode', False)
        combo_tier = getattr(user_profile.game_stats, 'combo_tier_reached', 0)
        return combo_active, combo_tier

    def _get_share_status(self, user_profile) -> Tuple[bool, int]:
        """Get current share status"""
        share_active = getattr(user_profile.game_stats, 'share_active', False)
        share_countdown = 0
        if hasattr(user_profile, 'get_share_countdown'):
            share_countdown = user_profile.get_share_countdown()
        return share_active, share_countdown

    def _get_combo_multiplier(self, combo_tier: int) -> float:
        """Get multiplier for combo tier"""
        if combo_tier >= 3:
            return config.combo_multiplier_t3
        elif combo_tier >= 2:
            return config.combo_multiplier_t2
        elif combo_tier >= 1:
            return config.combo_multiplier_t1
        else:
            return 1.0

class SecondaryProcessor:
    """
    Handles delayed processing for notifications, achievements, milestones (50-200ms target).
    Performs complex calculations that don't need immediate display.
    """

    def __init__(self):
        self.achievement_cache = {}
        self.milestone_cache = {}

    async def process_delayed_data(self, event_data: LikeEventData, user_profile,
                                 immediate_data: UserStatsData) -> ProcessingResult:
        """
        Process delayed data including achievements, milestones, detailed calculations.
        Target: Complete within 200ms total (including immediate processing)
        """
        start_time = time.time()

        # Calculate idle sprites (full calculation)
        idle_sprites = await self._calculate_idle_sprites(user_profile, event_data.timestamp)

        # Check for milestones
        milestones = await self._check_milestones(user_profile, event_data)

        # Check for achievements
        achievements = await self._check_achievements(user_profile, event_data)

        # Calculate upgrade stones earned
        upgrade_stones_earned = len(milestones) + len(achievements)

        # Determine combo changes
        combo_activated = await self._check_combo_changes(user_profile, event_data)

        processing_time = (time.time() - start_time) * 1000

        return ProcessingResult(
            user_id=event_data.user_id,
            username=event_data.username,
            sprites_earned=immediate_data.sprites_gained_this_event,
            total_multiplier=immediate_data.current_total_multiplier,
            idle_sprites_earned=idle_sprites,
            combo_activated=combo_activated,
            combo_tier=immediate_data.combo_tier,
            share_active=immediate_data.share_active,
            milestones_reached=milestones,
            achievements_unlocked=achievements,
            upgrade_stones_earned=upgrade_stones_earned,
            processing_time_ms=processing_time
        )

    async def _calculate_idle_sprites(self, user_profile, current_time) -> int:
        """Calculate idle sprites since last event"""
        # This needs approval for exact calculation method
        # Basic implementation - will need refinement
        if hasattr(user_profile, 'calculate_idle_sprites'):
            idle_sprites, _ = user_profile.calculate_idle_sprites(current_time)
            return int(idle_sprites)
        return 0

    async def _check_milestones(self, user_profile, event_data: LikeEventData) -> List[Dict[str, Any]]:
        """Check for milestone achievements"""
        milestones = []

        # Like milestones (needs approval for exact thresholds)
        current_likes = getattr(user_profile, 'Likes', 0) + event_data.likes_count

        # Check tier 1 milestones (every 100 likes)
        if current_likes >= config.likes_milestone_t1:
            milestone_count = current_likes // config.likes_milestone_t1
            cache_key = f"likes_t1_{user_profile.UniqueID}"

            if cache_key not in self.milestone_cache:
                self.milestone_cache[cache_key] = 0

            if milestone_count > self.milestone_cache[cache_key]:
                milestones.append({
                    'type': 'like_milestone',
                    'tier': 1,
                    'threshold': config.likes_milestone_t1,
                    'current_value': current_likes
                })
                self.milestone_cache[cache_key] = milestone_count

        return milestones

    async def _check_achievements(self, user_profile, event_data: LikeEventData) -> List[str]:
        """Check for achievement unlocks"""
        achievements = []

        # First like achievement
        if not hasattr(user_profile.achievements, 'FirstLike') or not user_profile.achievements.FirstLike:
            achievements.append("FIRST LIKE")
            user_profile.achievements.FirstLike = True

        # Following achievement
        if event_data.is_following and (not hasattr(user_profile.achievements, 'Followed') or not user_profile.achievements.Followed):
            achievements.append("FOLLOWED STREAMER")
            user_profile.achievements.Followed = True

        return achievements

    async def _check_combo_changes(self, user_profile, event_data: LikeEventData) -> bool:
        """Check if combo mode was activated this event"""
        # This needs approval for exact combo detection logic
        # Basic implementation - will need refinement based on likes per minute calculation
        return False  # Placeholder

class DataPersistenceManager:
    """
    Manages data persistence with caching and queued writes for optimal performance.
    Immediate data goes to cache, full profiles queued for database writes.
    """

    def __init__(self):
        self.immediate_cache = {}  # user_id: immediate data for instant access
        self.write_queue = []      # Queue of full user profiles to save
        self.write_lock = asyncio.Lock()

    async def cache_immediate_data(self, user_id: str, user_stats: UserStatsData) -> None:
        """Cache immediate data for instant UI access"""
        self.immediate_cache[user_id] = {
            'stats': user_stats,
            'cached_at': datetime.now()
        }

    async def queue_full_save(self, user_id: str, user_profile) -> None:
        """Queue complete user profile for database save"""
        async with self.write_lock:
            # Remove any existing queued save for this user to prevent duplicates
            self.write_queue = [item for item in self.write_queue if item['user_id'] != user_id]

            # Add new save to queue
            self.write_queue.append({
                'user_id': user_id,
                'profile': user_profile,
                'queued_at': datetime.now()
            })

    async def flush_write_queue(self) -> int:
        """Process all queued database writes"""
        async with self.write_lock:
            if not self.write_queue:
                return 0

            items_to_process = list(self.write_queue)
            self.write_queue.clear()

        saves_completed = 0
        for item in items_to_process:
            try:
                # This would call the actual database save method
                # await self._save_user_profile(item['user_id'], item['profile'])
                saves_completed += 1

                if config.debug_mode:
                    print(f"[PERSISTENCE] Saved profile for {item['user_id']}")

            except Exception as e:
                print(f"[PERSISTENCE ERROR] Failed to save {item['user_id']}: {e}")

        return saves_completed

    def get_cached_data(self, user_id: str) -> Optional[UserStatsData]:
        """Get cached immediate data for user"""
        if user_id in self.immediate_cache:
            return self.immediate_cache[user_id]['stats']
        return None

    def cleanup_cache(self, max_age_minutes: int = 10) -> None:
        """Clean up old cached data"""
        cutoff_time = datetime.now() - timedelta(minutes=max_age_minutes)

        expired_users = [
            user_id for user_id, data in self.immediate_cache.items()
            if data['cached_at'] < cutoff_time
        ]

        for user_id in expired_users:
            del self.immediate_cache[user_id]

        if config.debug_mode and expired_users:
            print(f"[PERSISTENCE] Cleaned up {len(expired_users)} expired cache entries")

# Global processor instances
immediate_processor = ImmediateProcessor()
secondary_processor = SecondaryProcessor()
data_manager = DataPersistenceManager()