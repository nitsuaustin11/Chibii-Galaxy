from TikTokLive import TikTokLiveClient
from TikTokLive.events import ConnectEvent, JoinEvent, LikeEvent, CommentEvent, GiftEvent, FollowEvent, ShareEvent
from datetime import datetime, timedelta
import asyncio
import re

from user_profile import UserProfile
from json_db import (JSONDatabase, upsert_db, get_user_profile, update_user_stats, 
                     add_recent_event, add_like_event, get_global_stats, update_global_stats,
                     add_global_like_event, get_global_likes_last_minute, get_global_sprites_last_minute,
                     get_global_rates)
from store import GameStore, UpgradeManager
from async_db_queue import db_queue
from discord_events import (send_milestone_event, send_gift_event, send_follow_event, 
                           send_share_event, send_like_combo_event, send_achievement_event, send_combo_tier_event)
from config import config

# Configuration loaded from config.env
STREAMER_USERNAME = config.STREAMER_USERNAME
DATABASE_FILE = f"{STREAMER_USERNAME}_data.json"

def safe_print(message):
    """Print message with Unicode character handling for Windows console"""
    try:
        print(message)
    except UnicodeEncodeError:
        # Replace problematic Unicode characters with ASCII equivalents
        safe_message = message.encode('ascii', 'replace').decode('ascii')
        print(safe_message)

# Global variables for session management
active_users = {}  # Cache active user profiles

# Removed Discord webhook initialization
db = JSONDatabase()

class TikTokGameHandler:
    def __init__(self, streamer_username):
        self.streamer_username = streamer_username
        self.database_file = f"{streamer_username}_data.json"
        self.client = TikTokLiveClient(unique_id=streamer_username)
        self.setup_event_handlers()
    
    def setup_event_handlers(self):
        """Setup all TikTok event handlers"""
        self.client.on(ConnectEvent)(self.on_connect)
        self.client.on(LikeEvent)(self.on_like)
        self.client.on(FollowEvent)(self.on_follow)
        self.client.on(CommentEvent)(self.on_comment)
        self.client.on(ShareEvent)(self.on_share)
        self.client.on(GiftEvent)(self.on_gift)
    
    def get_or_create_user(self, event_user, event_type="unknown"):
        """Get existing user or create new profile"""
        unique_id = event_user.unique_id
        
        # Check cache first
        if unique_id in active_users:
            return active_users[unique_id]
        
        # Check database
        user_data = get_user_profile(self.database_file, unique_id)
        
        if user_data:
            # Load existing user
            user = self.load_user_from_data(user_data)
            active_users[unique_id] = user
            return user
        else:
            # Create new user
            user = self.create_new_user(event_user, event_type)
            active_users[unique_id] = user
            return user
    
    def create_new_user(self, event_user, event_type):
        """Create new user profile"""
        unique_id = event_user.unique_id
        nickname = getattr(event_user, 'nickname', unique_id)
        profile_pic = ""
        
        # Get profile picture if available
        if hasattr(event_user, 'avatar_thumb') and event_user.avatar_thumb and event_user.avatar_thumb.m_urls:
            profile_pic = event_user.avatar_thumb.m_urls[0]
        
        # Check if following (for like events)
        is_following = False
        if hasattr(event_user, 'follow_info') and event_user.follow_info:
            is_following = event_user.follow_info.follow_status == 1
        
        # Create user profile
        user = UserProfile(nickname, f"New {event_type} user", unique_id, 0, "CURRENT_STREAM")
        user.profile_pic = profile_pic
        user.Following = is_following
        user.HasFollowed = is_following
        user.last_event_time = datetime.now()
        
        # If following, set idle multiplier to 1.0 (from 0) and award follow achievement
        if is_following:
            # This is a new user joining already following - award follow achievement
            user.game_stats.IdleMultiplier = 1.0
            achievement_stones = self.check_achievements_and_award_stones(user, "follow", 1)
            if achievement_stones > 0:
                user.game_stats.UpgradeStones += achievement_stones
        
        # Queue database save
        self.queue_user_save(user)
        
        # Don't print every new user - only log internally
        return user
    
    def load_user_from_data(self, user_data):
        """Load UserProfile from database data"""
        user = UserProfile(
            user_data.get("username", "Unknown"),
            user_data.get("profile", "Loaded user"),
            user_data["unique_id"],
            user_data.get("total_likes_sent", 0),
            "CURRENT_STREAM"
        )
        
        # Load basic data
        user.profile_pic = user_data.get("profile_pic", "")
        user.TotalComments = user_data.get("total_comments", 0)
        user.Following = user_data.get("following", False)
        user.HasFollowed = user_data.get("has_followed", False)
        user.Shares = user_data.get("total_shares", 0)
        user.last_event_time = user_data.get("last_event_time", datetime.now().isoformat())
        
        # Load lifetime stats (persistent across evolutions)
        user.LifetimeLikes = user_data.get("lifetime_likes", user.Likes)  # Default to current likes if not set
        user.LifetimeComments = user_data.get("lifetime_comments", 0)
        user.LifetimeShares = user_data.get("lifetime_shares", user.Shares)  # Default to current shares if not set
        user.LifetimeTotalComments = user_data.get("lifetime_total_comments", user.TotalComments)  # Default to current if not set
        user.LifetimeGifts = user_data.get("lifetime_gifts", 0)
        
        # Load game stats
        game_stats = user_data.get("game_stats", {})
        user.game_stats.Sprites_Total = game_stats.get("sprites_total", 0)
        user.game_stats.UpgradeStones = game_stats.get("upgrade_stones", 0)
        user.game_stats.LikeMultiplier = game_stats.get("like_multiplier", 1.0)
        user.game_stats.IdleMultiplier = game_stats.get("idle_multiplier", 1.0)
        user.game_stats.ShareMultiplier = game_stats.get("share_multiplier", 1.0)
        user.game_stats.baseLikeMultiplier = game_stats.get("base_like_multiplier", 1.0)
        user.game_stats.baseIdleMultiplier = game_stats.get("base_idle_multiplier", 1.0)
        user.game_stats.baseShareMultiplier = game_stats.get("base_share_multiplier", 1.0)
        user.game_stats.baseComboMultiplier = game_stats.get("base_combo_multiplier", 1.0)
        user.game_stats.baseUpgradeStonesStart = game_stats.get("base_upgrade_stones_start", 0)
        user.game_stats.MultiPurchased = game_stats.get("multi_purchased", 0)
        user.game_stats.IdlePurchased = game_stats.get("idle_purchased", 0)
        user.game_stats.UpgradesPurchased = game_stats.get("share_purchased", 0)
        user.game_stats.Evolved = game_stats.get("evolved", 0)
        user.game_stats.Combo_mode = game_stats.get("combo_mode", False)
        user.game_stats.diamonds = user_data.get("diamonds_received", 0)
        
        # Load evolution tracking (persistent, never reset)
        user.game_stats.evolution_stones_collected = game_stats.get("evolution_stones_collected", 0)
        user.game_stats.evolution_number = game_stats.get("evolution_number", 0)
        user.game_stats.current_evolution_stones = game_stats.get("current_evolution_stones", 0)
        
        # Load milestone tracking
        user.game_stats.likes_stones_earned = game_stats.get("likes_stones_earned", 0)
        user.game_stats.comments_stones_earned = game_stats.get("comments_stones_earned", 0)
        user.game_stats.shares_milestone_progress = game_stats.get("shares_milestone_progress", 0)
        user.game_stats.watch_time_milestone_progress = game_stats.get("watch_time_milestone_progress", 0)
        user.game_stats.consecutive_minutes_watched = game_stats.get("consecutive_minutes_watched", 0.0)
        user.game_stats.last_minute_milestone = game_stats.get("last_minute_milestone", 0)
        
        # Load share system
        user.game_stats.share_start_time = game_stats.get("share_start_time", None)
        user.game_stats.share_duration_seconds = game_stats.get("share_duration_seconds", 0)
        user.game_stats.share_multiplier_bonus = game_stats.get("share_multiplier_bonus", 0.0)
        user.game_stats.share_active = game_stats.get("share_active", False)
        
        # Load combo tracking
        user.game_stats.combo_tier_reached = game_stats.get("combo_tier_reached", 0)
        combo_start_time_str = game_stats.get("combo_start_time", None)
        user.game_stats.combo_start_time = datetime.fromisoformat(combo_start_time_str) if combo_start_time_str else None
        user.game_stats.combo_duration_stone_awarded = game_stats.get("combo_duration_stone_awarded", False)
        
        # Load power stones
        power_stones = user_data.get("power_stones", {})
        user.power_stones.Generic = power_stones.get("generic", 0)
        user.power_stones.Common = power_stones.get("common", 0)
        user.power_stones.Rare = power_stones.get("rare", 0)
        user.power_stones.Epic = power_stones.get("epic", 0)
        user.power_stones.Legendary = power_stones.get("legendary", 0)
        
        # Load power stone display tracking
        user.game_stats.power_stone_display_tier = game_stats.get("power_stone_display_tier", "Generic")
        user.game_stats.power_stone_last_displayed = game_stats.get("power_stone_last_displayed", 
            {"Generic": 0, "Common": 0, "Rare": 0, "Epic": 0, "Legendary": 0})
        
        # Load achievements
        achievement_data = user_data.get("achievements", {})
        self._load_achievements(user, achievement_data)
        
        # If no achievements were loaded, this is an existing user without achievement data
        # Pre-mark achievements they should already have (migration)
        if not achievement_data:
            self._migrate_existing_user_achievements(user)
        
        return user
    
    def check_achievements_and_award_stones(self, user, achievement_type, current_value):
        """Check for achievements and award upgrade stones"""
        stones_awarded = 0
        achievements_unlocked = []
        
        # Check basic achievements first
        if achievement_type == "likes" and current_value >= 1:
            if not user.achievements.FirstLike:
                user.achievements.FirstLike = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST LIKE")
        
        if achievement_type == "follow" and current_value >= 1:
            if not user.achievements.Followed:
                user.achievements.Followed = True
                stones_awarded += 1
                achievements_unlocked.append("FOLLOWED STREAMER")
        
        if achievement_type == "shares" and current_value >= 1:
            if not user.achievements.FirstShare:
                user.achievements.FirstShare = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST SHARE")
        
        if achievement_type == "comments" and current_value >= 1:
            if not user.achievements.First_Comment:
                user.achievements.First_Comment = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST COMMENT")
        
        if achievement_type == "sprites" and current_value >= 1:
            if not getattr(user.achievements, "first_sprite", False):
                setattr(user.achievements, "first_sprite", True)
                stones_awarded += 1
                achievements_unlocked.append("FIRST SPRITE")
        
        if achievement_type == "diamonds" and current_value >= 1:
            if not getattr(user.achievements, "first_diamond", False):
                setattr(user.achievements, "first_diamond", True)
                stones_awarded += 1
                achievements_unlocked.append("FIRST DIAMOND")
        
        # Check power stone achievements
        if achievement_type == "power_stones":
            # Basic power stone achievements
            if user.power_stones.Generic >= 1 and not user.achievements.FirstGeneric:
                user.achievements.FirstGeneric = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST GENERIC")
            if user.power_stones.Generic >= 10 and not user.achievements.First_10_Generic:
                user.achievements.First_10_Generic = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 10 GENERIC")
            if user.power_stones.Generic >= 50 and not user.achievements.First_50_Generic:
                user.achievements.First_50_Generic = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 50 GENERIC")
                
            if user.power_stones.Common >= 1 and not user.achievements.FirstCommon:
                user.achievements.FirstCommon = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST COMMON")
            if user.power_stones.Common >= 10 and not user.achievements.First_10_Common:
                user.achievements.First_10_Common = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 10 COMMON")
            if user.power_stones.Common >= 50 and not user.achievements.First_50_Common:
                user.achievements.First_50_Common = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 50 COMMON")
                
            if user.power_stones.Rare >= 1 and not user.achievements.FirstRare:
                user.achievements.FirstRare = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST RARE")
            if user.power_stones.Rare >= 10 and not user.achievements.First_10_Rare:
                user.achievements.First_10_Rare = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 10 RARE")
            if user.power_stones.Rare >= 50 and not user.achievements.First_50_Rare:
                user.achievements.First_50_Rare = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 50 RARE")
                
            if user.power_stones.Epic >= 1 and not user.achievements.FirstEpic:
                user.achievements.FirstEpic = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST EPIC")
            if user.power_stones.Epic >= 10 and not user.achievements.First_10_Epic:
                user.achievements.First_10_Epic = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 10 EPIC")
            if user.power_stones.Epic >= 50 and not user.achievements.First_50_Epic:
                user.achievements.First_50_Epic = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 50 EPIC")
                
            if user.power_stones.Legendary >= 1 and not user.achievements.FirstLegendary:
                user.achievements.FirstLegendary = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST LEGENDARY")
            if user.power_stones.Legendary >= 10 and not user.achievements.First_10_Legendary:
                user.achievements.First_10_Legendary = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 10 LEGENDARY")
            if user.power_stones.Legendary >= 50 and not user.achievements.First_50_Legendary:
                user.achievements.First_50_Legendary = True
                stones_awarded += 1
                achievements_unlocked.append("FIRST 50 LEGENDARY")
        
        # Define milestone achievements
        achievement_milestones = {
            "likes": [1, 50, 100, 250, 500, 1000, 2500, 5000, 7500, 10000, 12500, 15000, 25000, 50000, 100000],
            "comments": [1, 10, 25, 50, 100, 250, 500, 1000, 1250, 1500, 2500, 5000, 10000],
            "sprites": [100, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000, 1250000, 1500000, 1750000, 2000000],
            "shares": [1, 5, 10, 20, 50, 100],
            "diamonds": [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000]
        }
        
        if achievement_type in achievement_milestones:
            for milestone in achievement_milestones[achievement_type]:
                if current_value >= milestone:
                    # Skip milestone 1 for these types since we handle them as basic achievements above
                    if milestone == 1 and achievement_type in ["likes", "comments", "shares", "diamonds"]:
                        continue
                    # Skip milestone 100 for sprites since we handle "first sprite" separately
                    if milestone == 100 and achievement_type == "sprites":
                        continue
                    
                    # Use naming pattern that matches predefined achievements: First_50_Likes, First_100_Comments, etc.
                    achievement_key = f"First_{milestone}_{achievement_type.title()}"
                    
                    # Check if achievement already unlocked (Default False means not unlocked yet)
                    if not getattr(user.achievements, achievement_key, False):
                        setattr(user.achievements, achievement_key, True)
                        stones_awarded += 1
                        achievements_unlocked.append(f"FIRST {milestone} {achievement_type.upper()}")
        
        # Award stones and log achievements
        if stones_awarded > 0:
            user.game_stats.UpgradeStones += stones_awarded
        
        # Send achievement events to Discord and print achievement messages with progress
        if achievements_unlocked:
            # Get achievement progress after unlocking
            unlocked, total = user.achievements.get_achievement_progress()
            
            for achievement in achievements_unlocked:
                safe_print(f"[ACHIEVEMENT] {user.UserName}: {achievement} | +1 upgrade stone | {user.game_stats.UpgradeStones} Available | ({unlocked}/{total}) achievements")
                # Get current multipliers for Discord display
                idle_mult = user.game_stats.IdleMultiplier
                like_mult = user.game_stats.LikeMultiplier  
                share_mult = 1.0  # Default, could be from share state if available
                send_achievement_event(user.UserName, achievement, f"{unlocked}/{total} achievements", 
                                     user.game_stats.Sprites_Total, idle_mult, like_mult, share_mult, user.game_stats.UpgradeStones)
        
        return stones_awarded
    
    def check_combo_mode_from_likes(self, user, current_time=None):
        """Check combo mode based on recent_events likes list"""
        if current_time is None:
            current_time = datetime.now()
        
        # Get user data from database to access recent_events
        user_data = get_user_profile(self.database_file, user.UniqueID)
        if not user_data or "recent_events" not in user_data:
            return False, False
        
        # Calculate total likes in last minute from recent_events list
        total_likes_last_minute = sum(event[0] for event in user_data["recent_events"])
        
        # Update combo mode
        was_combo_mode = user.game_stats.Combo_mode
        user.game_stats.Combo_mode = total_likes_last_minute >= 100
        
        return user.game_stats.Combo_mode, was_combo_mode
    
    def update_user_combo_mode(self, user, current_time=None):
        """Update combo mode based on user's in-memory like tracking"""
        if current_time is None:
            current_time = datetime.now()
        
        # Update user's activity tracking (in memory, no database read)
        user.stream_activity.log_event('like')
        
        # Check combo mode based on in-memory activity
        was_combo = user.game_stats.Combo_mode
        user.game_stats.Combo_mode = user.stream_activity.is_combo_mode()
        
        return user.game_stats.Combo_mode, was_combo
    
    def queue_user_save(self, user):
        """Queue user profile save to database"""
        user_data = {
            "unique_id": user.UniqueID,
            "username": user.UserName,
            "profile_pic": getattr(user, 'profile_pic', ''),
            "total_likes_sent": user.Likes,
            "total_comments": user.TotalComments,
            "following": user.Following,
            "has_followed": user.HasFollowed,
            "diamonds_received": user.game_stats.diamonds,
            "total_shares": user.Shares,
            "last_event_time": user.last_event_time.isoformat() if isinstance(user.last_event_time, datetime) else user.last_event_time,
            
            # Lifetime stats (persistent across evolutions)
            "lifetime_likes": user.LifetimeLikes,
            "lifetime_comments": user.LifetimeComments,
            "lifetime_shares": user.LifetimeShares,
            "lifetime_total_comments": user.LifetimeTotalComments,
            "lifetime_gifts": user.LifetimeGifts,
            
            "game_stats": {
                "sprites_total": user.game_stats.Sprites_Total,
                "upgrade_stones": user.game_stats.UpgradeStones,
                "like_multiplier": user.game_stats.LikeMultiplier,
                "idle_multiplier": user.game_stats.IdleMultiplier,
                "share_multiplier": user.game_stats.ShareMultiplier,
                "base_like_multiplier": user.game_stats.baseLikeMultiplier,
                "base_idle_multiplier": user.game_stats.baseIdleMultiplier,
                "base_share_multiplier": user.game_stats.baseShareMultiplier,
                "base_combo_multiplier": user.game_stats.baseComboMultiplier,
                "base_upgrade_stones_start": user.game_stats.baseUpgradeStonesStart,
                "multi_purchased": user.game_stats.MultiPurchased,
                "idle_purchased": user.game_stats.IdlePurchased,
                "share_purchased": user.game_stats.UpgradesPurchased,
                "evolved": user.game_stats.Evolved,
                "combo_mode": user.game_stats.Combo_mode,
                "evolution_stones_collected": user.game_stats.evolution_stones_collected,
                "evolution_number": user.game_stats.evolution_number,
                "current_evolution_stones": user.game_stats.current_evolution_stones,
                "likes_stones_earned": getattr(user.game_stats, 'likes_stones_earned', 0),
                "comments_stones_earned": getattr(user.game_stats, 'comments_stones_earned', 0),
                "shares_milestone_progress": getattr(user.game_stats, 'shares_milestone_progress', 0),
                "watch_time_milestone_progress": getattr(user.game_stats, 'watch_time_milestone_progress', 0),
                "consecutive_minutes_watched": getattr(user.game_stats, 'consecutive_minutes_watched', 0.0),
                "last_minute_milestone": getattr(user.game_stats, 'last_minute_milestone', 0),
                "share_start_time": getattr(user.game_stats, 'share_start_time', None),
                "share_duration_seconds": getattr(user.game_stats, 'share_duration_seconds', 0),
                "share_multiplier_bonus": getattr(user.game_stats, 'share_multiplier_bonus', 0.0),
                "share_active": getattr(user.game_stats, 'share_active', False),
                "combo_tier_reached": getattr(user.game_stats, 'combo_tier_reached', 0),
                "combo_start_time": user.game_stats.combo_start_time.isoformat() if getattr(user.game_stats, 'combo_start_time', None) else None,
                "combo_duration_stone_awarded": getattr(user.game_stats, 'combo_duration_stone_awarded', False),
                "power_stone_display_tier": getattr(user.game_stats, 'power_stone_display_tier', "Generic"),
                "power_stone_last_displayed": getattr(user.game_stats, 'power_stone_last_displayed', {"Generic": 0, "Common": 0, "Rare": 0, "Epic": 0, "Legendary": 0})
            },
            
            "power_stones": {
                "generic": user.power_stones.Generic,
                "common": user.power_stones.Common,
                "rare": user.power_stones.Rare,
                "epic": user.power_stones.Epic,
                "legendary": user.power_stones.Legendary
            },
            
            "achievements": self._serialize_achievements(user.achievements),
            
            "last_updated": datetime.now().isoformat()
        }
        
        db_queue.queue_user_write(self.database_file, user.UniqueID, user_data)
    
    def _serialize_achievements(self, achievements):
        """Convert achievements object to dictionary for saving"""
        achievement_data = {}
        for attr in dir(achievements):
            if not attr.startswith('_') and not callable(getattr(achievements, attr)):
                value = getattr(achievements, attr)
                if isinstance(value, bool):
                    achievement_data[attr] = value
        return achievement_data
    
    def _load_achievements(self, user, achievement_data):
        """Load achievements from dictionary data"""
        if not achievement_data:
            return
        
        for attr, value in achievement_data.items():
            if isinstance(value, bool):
                # Load both static and dynamic achievements
                setattr(user.achievements, attr, value)
    
    def _migrate_existing_user_achievements(self, user):
        """Migrate existing user by pre-marking achievements they should already have"""
        safe_print(f"[MIGRATION] Pre-marking existing achievements for {user.UserName}")
        
        # Basic achievements (use lifetime stats)
        if user.LifetimeLikes >= 1:
            user.achievements.FirstLike = True
        if user.HasFollowed:
            user.achievements.Followed = True
        if user.LifetimeShares >= 1:
            user.achievements.FirstShare = True
        if user.LifetimeTotalComments >= 1:
            user.achievements.First_Comment = True
        if user.game_stats.Sprites_Total >= 1:
            setattr(user.achievements, "first_sprite", True)
        if user.LifetimeGifts >= 1:
            setattr(user.achievements, "first_diamond", True)
        
        # Milestone achievements - mark all that they qualify for
        achievement_milestones = {
            "likes": [1, 50, 100, 250, 500, 1000, 2500, 5000, 7500, 10000, 12500, 15000, 25000, 50000, 100000],
            "comments": [1, 10, 25, 50, 100, 250, 500, 1000, 1250, 1500, 2500, 5000, 10000],
            "sprites": [100, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000, 1250000, 1500000, 1750000, 2000000],
            "shares": [1, 5, 10, 20, 50, 100],
            "diamonds": [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000]
        }
        
        # Get lifetime values for achievement checking
        current_values = {
            "likes": user.LifetimeLikes,
            "comments": user.LifetimeTotalComments,
            "sprites": user.game_stats.Sprites_Total,
            "shares": user.LifetimeShares,
            "diamonds": user.LifetimeGifts
        }
        
        # Pre-mark milestone achievements
        for achievement_type, milestones in achievement_milestones.items():
            current_value = current_values[achievement_type]
            for milestone in milestones:
                if current_value >= milestone:
                    # Skip milestone 1 for these types since we handle them as basic achievements above
                    if milestone == 1 and achievement_type in ["likes", "comments", "shares", "diamonds"]:
                        continue
                    # Skip milestone 100 for sprites since we handle "first sprite" separately
                    if milestone == 100 and achievement_type == "sprites":
                        continue
                    
                    # Use correct naming pattern
                    achievement_key = f"First_{milestone}_{achievement_type.title()}"
                    if hasattr(user.achievements, achievement_key):
                        setattr(user.achievements, achievement_key, True)
                    else:
                        # For dynamic achievements that don't exist in the class
                        setattr(user.achievements, achievement_key, True)
        
        safe_print(f"[MIGRATION] Completed achievement migration for {user.UserName}")
    
    def calculate_user_ranking(self, user_id, user_power_stones=None):
        """Calculate user's rank based on power stone score among all users"""
        try:
            # Load all user data from database
            data = db.load_data(self.database_file)
            if not data:
                return 1, 1  # rank 1/1 if no data
            
            # Extract power stone scores for all users
            user_power_scores = []
            for uid, user_data in data.items():
                if uid == "global_stats":
                    continue
                
                # Get power stones data
                power_stones_data = user_data.get("power_stones", {})
                generic = power_stones_data.get("generic", 0)
                common = power_stones_data.get("common", 0)
                rare = power_stones_data.get("rare", 0)
                epic = power_stones_data.get("epic", 0)
                legendary = power_stones_data.get("legendary", 0)
                
                # Calculate power score using same formula as PowerStones class
                power_score = 0
                power_score += generic * 1
                power_score += common * 100
                power_score += rare * 10000
                power_score += epic * 1000000
                power_score += legendary * 100000000
                
                user_power_scores.append((uid, power_score, generic, common, rare, epic, legendary))
            
            # Sort by power score (descending - highest first)
            user_power_scores.sort(key=lambda x: x[1], reverse=True)
            
            # Find current user's rank
            user_rank = 1
            for rank, (uid, score, g, c, r, e, l) in enumerate(user_power_scores, 1):
                if uid == user_id:
                    user_rank = rank
                    break
            
            total_players = len(user_power_scores)
            return user_rank, total_players
            
        except Exception as e:
            print(f"[RANKING ERROR] {e}")
            return 1, 1
    
    def get_top_players(self, limit=10):
        """Get top players by power stone score for leaderboard"""
        try:
            data = db.load_data(self.database_file)
            if not data:
                return []
            
            # Extract user data with power stones
            players = []
            for uid, user_data in data.items():
                if uid == "global_stats":
                    continue
                
                username = user_data.get("username", "Unknown")
                game_stats = user_data.get("game_stats", {})
                evolution = game_stats.get("evolved", 0)
                
                # Get power stones data
                power_stones_data = user_data.get("power_stones", {})
                generic = power_stones_data.get("generic", 0)
                common = power_stones_data.get("common", 0)
                rare = power_stones_data.get("rare", 0)
                epic = power_stones_data.get("epic", 0)
                legendary = power_stones_data.get("legendary", 0)
                
                # Calculate power score
                power_score = 0
                power_score += generic * 1
                power_score += common * 100
                power_score += rare * 10000
                power_score += epic * 1000000
                power_score += legendary * 100000000
                
                players.append({
                    'username': username,
                    'power_score': power_score,
                    'evolution': evolution,
                    'power_stones': {
                        'generic': generic,
                        'common': common,
                        'rare': rare,
                        'epic': epic,
                        'legendary': legendary
                    },
                    'uid': uid
                })
            
            # Sort by power score descending and return top N
            players.sort(key=lambda x: x['power_score'], reverse=True)
            return players[:limit]
            
        except Exception as e:
            print(f"[LEADERBOARD ERROR] {e}")
            return []
    
    async def on_connect(self, event: ConnectEvent):
        """Handle connection to stream"""
        print(f"[CONNECTED] Room ID: {self.client.room_id}")
        print(f"[DATABASE] Using file: {self.database_file}")
        
        # Start the async database queue
        await db_queue.start()
        print(f"[DATABASE] Async queue started")
    
    async def on_like(self, event: LikeEvent):
        """Handle like events with comprehensive game logic"""
        current_time = datetime.now()
        user = self.get_or_create_user(event.user, "like")
        
        # Calculate idle sprites since last event
        idle_sprites, idle_seconds = user.calculate_idle_sprites(current_time)
        if idle_sprites > 0:
            idle_stone_msg = user.game_stats.add_sprites(idle_sprites, user.power_stones)
            
            # Check power stone achievements if stones were awarded
            if idle_stone_msg:
                power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                if power_stone_achievements > 0:
                    user.game_stats.UpgradeStones += power_stone_achievements
            
            # Display power stone rewards (but not for generic stones - reduce spam)
            if idle_stone_msg:
                should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                if should_display:
                    print(f"[POWER STONES] {user.UserName}: {display_message} (idle sprites)")
        
        # Process likes
        likes_count = event.count  # 1-15 likes per event
        user.Likes += likes_count
        user.LifetimeLikes += likes_count  # Track lifetime total
        
        # Log clicks for clicks per second tracking
        user.stream_activity.log_click(likes_count)
        
        # Add like event to recent_events for combo tracking (immediate for combo detection)
        add_like_event(self.database_file, user.UniqueID, likes_count)
        
        # Check combo mode based on database likes list (after like event was added)
        combo_active, was_combo = self.check_combo_mode_from_likes(user, current_time)
        
        # Get likes per minute for progressive combo multiplier
        user_data = get_user_profile(self.database_file, user.UniqueID)
        total_likes_last_minute = 0
        if user_data and "recent_events" in user_data:
            total_likes_last_minute = sum(event[0] for event in user_data["recent_events"])
        
        # Calculate sprites using user's total multiplier system (includes progressive combo)
        total_multiplier, base_mult, combo_state, share_state, like_mult, current_tier = user.get_total_like_multiplier(total_likes_last_minute, current_time)
        total_sprites = likes_count * total_multiplier
        
        # Handle combo tier transitions and announcements
        previous_tier = user.game_stats.combo_tier_reached
        
        # Detect tier changes (up or down) and check combo achievements
        if current_tier != previous_tier:
            # Update the tier
            user.game_stats.combo_tier_reached = current_tier
            
            # Check combo stage achievements when reaching new tiers
            combo_stones_awarded = 0
            if current_tier >= 1 and not user.achievements.FirstComboStage1:
                user.achievements.FirstComboStage1 = True
                combo_stones_awarded += 1
                print(f"[ACHIEVEMENT] {user.UserName}: FIRST COMBO STAGE 1 | +1 upgrade stone | {user.game_stats.UpgradeStones} Available")
            if current_tier >= 2 and not user.achievements.FirstComboStage2:
                user.achievements.FirstComboStage2 = True
                combo_stones_awarded += 1
                print(f"[ACHIEVEMENT] {user.UserName}: FIRST COMBO STAGE 2 | +1 upgrade stone | {user.game_stats.UpgradeStones} Available")
            if current_tier >= 3 and not user.achievements.FirstComboStage3:
                user.achievements.FirstComboStage3 = True
                combo_stones_awarded += 1
                print(f"[ACHIEVEMENT] {user.UserName}: FIRST COMBO STAGE 3 | +1 upgrade stone | {user.game_stats.UpgradeStones} Available")
            
            if combo_stones_awarded > 0:
                user.game_stats.UpgradeStones += combo_stones_awarded
            
            # Show COMBO MODE event for tier transitions
            if current_tier > 0 and previous_tier == 0:
                # Entering combo mode (0 → 100+)
                print(f"[COMBO MODE] {user.UserName}: COMBO MODE ACTIVATED! ({total_likes_last_minute} likes/min) | Total multiplier: {total_multiplier:.1f}x")
                send_combo_tier_event(user.UserName, "activated", current_tier, previous_tier, total_likes_last_minute,
                                    user.game_stats.Sprites_Total, user.game_stats.IdleMultiplier, like_mult, share_state, total_multiplier)
            elif current_tier == 0 and previous_tier > 0:
                # Exiting combo mode (any tier → 0)
                print(f"[COMBO MODE] {user.UserName}: COMBO MODE ENDED ({total_likes_last_minute} likes/min) | Total multiplier: {total_multiplier:.1f}x")
                send_combo_tier_event(user.UserName, "ended", current_tier, previous_tier, total_likes_last_minute,
                                    user.game_stats.Sprites_Total, user.game_stats.IdleMultiplier, like_mult, share_state, total_multiplier)
            elif current_tier > previous_tier:
                # Upgrading tier (100→200, 200→300, etc.)
                tier_names = {1: "100+", 2: "200+", 3: "300+"}
                print(f"[COMBO MODE] {user.UserName}: UPGRADED TO {tier_names.get(current_tier, str(current_tier))} TIER! ({total_likes_last_minute} likes/min) | Total multiplier: {total_multiplier:.1f}x")
                send_combo_tier_event(user.UserName, "upgraded", current_tier, previous_tier, total_likes_last_minute,
                                    user.game_stats.Sprites_Total, user.game_stats.IdleMultiplier, like_mult, share_state, total_multiplier)
            elif current_tier < previous_tier and current_tier > 0:
                # Downgrading tier (300→200, 200→100)
                tier_names = {1: "100+", 2: "200+", 3: "300+"}
                print(f"[COMBO MODE] {user.UserName}: DOWNGRADED TO {tier_names.get(current_tier, str(current_tier))} TIER ({total_likes_last_minute} likes/min) | Total multiplier: {total_multiplier:.1f}x")
                send_combo_tier_event(user.UserName, "downgraded", current_tier, previous_tier, total_likes_last_minute,
                                    user.game_stats.Sprites_Total, user.game_stats.IdleMultiplier, like_mult, share_state, total_multiplier)
        
        # Check for combo duration reward (1 minute maintained combo = 1 upgrade stone)
        if (user.game_stats.Combo_mode and 
            user.game_stats.combo_start_time and 
            not user.game_stats.combo_duration_stone_awarded):
            
            combo_duration = current_time - user.game_stats.combo_start_time
            if combo_duration.total_seconds() >= 60:  # 1 minute
                upgrade_stones_awarded = 1
                user.game_stats.combo_duration_stone_awarded = True
                
                # Check combo duration achievement
                if not user.achievements.ComboOneMintue:
                    user.achievements.ComboOneMintue = True
                    upgrade_stones_awarded += 1  # Extra stone for achievement
                    print(f"[ACHIEVEMENT] {user.UserName}: COMBO ONE MINUTE | +1 upgrade stone | {user.game_stats.UpgradeStones} Available (achievement)")
                
                user.game_stats.UpgradeStones += upgrade_stones_awarded
                print(f"[COMBO REWARD] {user.UserName}: +{upgrade_stones_awarded} upgrade stones for maintaining combo over 1 minute!")
        
        # Add sprites to user and log for power level calculation
        stone_message = user.game_stats.add_sprites(total_sprites, user.power_stones)
        user.stream_activity.log_sprites(total_sprites)
        
        # Check power stone achievements if stones were awarded
        if stone_message:
            power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
            if power_stone_achievements > 0:
                user.game_stats.UpgradeStones += power_stone_achievements
        
        # Display power stone rewards using tiered system
        if stone_message:
            should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
            if should_display:
                print(f"[POWER STONES] {user.UserName}: {display_message} (like sprites)")
        
        # Calculate power level (no console output, saved for later)
        sprites_per_sec, event_sprites, idle_sprites, effective_idle = user.get_power_level()
        
        # Check like milestones for upgrade stones
        like_stones, like_milestone_desc = user.check_like_milestones()
        
        # Check consecutive minute milestones
        time_stones = user.check_consecutive_minute_milestones(current_time)
        
        # Check achievements
        achievement_stones = self.check_achievements_and_award_stones(user, "likes", user.LifetimeLikes)
        sprite_stones = self.check_achievements_and_award_stones(user, "sprites", user.game_stats.Sprites_Total)
        
        # Queue database write instead of immediate save
        self.queue_user_save(user)
        
        # Create detailed event message with share countdown
        multiplier_details = f"{base_mult:.1f}x"
        share_countdown = user.get_share_countdown()
        if share_state > 1.0 and share_countdown > 0:
            multiplier_details += f" +{share_state:.1f}x share ({share_countdown}s left)"
        if combo_state > 1:
            multiplier_details += f" ×{combo_state:.0f} COMBO"
        
        idle_text = f" +{idle_sprites:.0f} idle sprites" if idle_sprites > 0 else ""
        stones_text = ""
        if like_stones > 0:
            stones_text += f" | +{like_stones} upgrade stones (likes milestone)"
        if achievement_stones > 0:
            stones_text += f" | +{achievement_stones} upgrade stones (achievements)"
        
        # Don't store like events as messages anymore - only track likes count for combo mode
        # Like events are already stored in recent_events as [count, timestamp] format
        
        # Send events to Discord and print console output for milestone achievements or combo mode changes
        if like_stones > 0:
            print(f"[LIKE MILESTONE] {user.UserName}: sent {like_milestone_desc}, +{like_stones} upgrade stone. {user.game_stats.UpgradeStones} Available.")
            send_milestone_event(user.UserName, "likes", user.Likes, user.game_stats.likes_stones_earned,
                               user.game_stats.Sprites_Total, user.game_stats.IdleMultiplier, like_mult, share_state)
        
        if achievement_stones > 0:
            safe_print(f"[ACHIEVEMENT] {user.UserName}: +{achievement_stones} upgrade stones (achievements)")
            # Achievement details will be sent individually in check_and_award_achievements
        
        if combo_active and not was_combo:
            print(f"[COMBO MODE] {user.UserName}: COMBO MODE ACTIVATED! (100+ likes/min) | Total multiplier: {total_multiplier:.1f}x")
# Removed Discord webhook combo call
        
        # Queue global stats update (non-blocking)
        db_queue.queue_global_stats_write(self.database_file, {
            "total_likes_all_users": likes_count,
            "total_sprites_all_users": total_sprites
        })
        
        # Add likes and sprites to global tracking for stream stage calculation (still needed for real-time rates)
        add_global_like_event(self.database_file, likes_count, total_sprites)
        
        # Get current global stats for stream stage info
        likes_per_second, sprites_per_second = get_global_rates(self.database_file)
        current_stage = get_global_stats(self.database_file)["stream_stage"]
    
    async def on_follow(self, event: FollowEvent):
        """Handle follow events"""
        current_time = datetime.now()
        user = self.get_or_create_user(event.user, "follow")
        
        # Calculate idle sprites
        idle_sprites, idle_seconds = user.calculate_idle_sprites(current_time)
        if idle_sprites > 0:
            idle_stone_msg = user.game_stats.add_sprites(idle_sprites, user.power_stones)
            
            # Check power stone achievements if stones were awarded
            if idle_stone_msg:
                power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                if power_stone_achievements > 0:
                    user.game_stats.UpgradeStones += power_stone_achievements
            
            # Display power stone rewards (but not for generic stones - reduce spam)
            if idle_stone_msg:
                should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                if should_display:
                    print(f"[POWER STONES] {user.UserName}: {display_message} (idle sprites)")
        
        # Process follow (only if not already followed)
        if not user.HasFollowed:
            old_multiplier = user.game_stats.IdleMultiplier
            user.follow_streamer()  # This adds +1 to base idle multiplier
            new_multiplier = user.game_stats.IdleMultiplier
            
            # Check consecutive minute milestones  
            time_stones = user.check_consecutive_minute_milestones(current_time)
            
            # Check achievements
            achievement_stones = self.check_achievements_and_award_stones(user, "follow", 1)
            
            # Queue database save
            self.queue_user_save(user)
            
            # Create event message
            idle_text = f" +{idle_sprites:.0f} idle sprites" if idle_sprites > 0 else ""
            stones_text = f" | +{achievement_stones} upgrade stones" if achievement_stones > 0 else ""
            event_message = f"Followed! Idle multiplier +1: {old_multiplier:.1f}x → {new_multiplier:.1f}x{idle_text}{stones_text}"
            add_recent_event(self.database_file, user.UniqueID, event_message)
            
            print(f"[FOLLOW] {user.UserName}: Idle multiplier {old_multiplier:.1f}x → {new_multiplier:.1f}x")
            send_follow_event(user.UserName)
    
    async def on_comment(self, event: CommentEvent):
        """Handle comment events with validation and upgrade processing"""
        current_time = datetime.now()
        user = self.get_or_create_user(event.user, "comment")
        comment_text = event.comment
        
        # Calculate idle sprites
        idle_sprites, idle_seconds = user.calculate_idle_sprites(current_time)
        if idle_sprites > 0:
            idle_stone_msg = user.game_stats.add_sprites(idle_sprites, user.power_stones)
            
            # Check power stone achievements if stones were awarded
            if idle_stone_msg:
                power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                if power_stone_achievements > 0:
                    user.game_stats.UpgradeStones += power_stone_achievements
            
            # Display power stone rewards (but not for generic stones - reduce spam)
            if idle_stone_msg:
                should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                if should_display:
                    print(f"[POWER STONES] {user.UserName}: {display_message} (idle sprites)")
        
        # Process comment
        is_game_command = comment_text.startswith("#")
        is_valid_comment = len(comment_text) >= 6
        
        # Handle game commands
        upgrade_message = ""
        if is_game_command:
            command_response = user.process_chat_command(comment_text, self.calculate_user_ranking)
            if "upgraded" in command_response.lower():
                upgrade_message = f" | {command_response}"
        
        # Count valid comments (6+ characters, max 10 duplicates)
        if is_valid_comment:
            # Check for duplicate comments
            if not hasattr(user, 'comment_history'):
                user.comment_history = {}
            
            duplicate_count = user.comment_history.get(comment_text, 0)
            if duplicate_count < 10:  # Allow up to 10 of same comment
                user.comment_history[comment_text] = duplicate_count + 1
                user.TotalComments += 1
                user.LifetimeTotalComments += 1  # Track lifetime total
                
                # Award comment sprites: 10 * (base_multiplier * combo_state * share_state * like_multiplier)
                # Comments use the same multiplier system but always get combo_state=1, share_state=1
                base_multiplier = user.game_stats.baseLikeMultiplier
                combo_state = 1.0  # No combo bonus for comments
                share_state = 1.0  # No share bonus for comments
                like_multiplier = user.game_stats.LikeMultiplier
                total_multiplier = base_multiplier * combo_state * share_state * like_multiplier
                comment_sprites = 10 * total_multiplier
                stone_message = user.game_stats.add_sprites(comment_sprites, user.power_stones)
                
                # Check power stone achievements if stones were awarded
                if stone_message:
                    power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                    if power_stone_achievements > 0:
                        user.game_stats.UpgradeStones += power_stone_achievements
                
                # Display power stone rewards using tiered system
                if stone_message:
                    should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                    if should_display:
                        print(f"[POWER STONES] {user.UserName}: {display_message} (comment sprites)")
                
                # Check comment milestones
                comment_stones, comment_milestone_desc = user.check_comment_milestones()
                
                # Check consecutive minute milestones
                time_stones = user.check_consecutive_minute_milestones(current_time)
                
                # Check achievements
                achievement_stones = self.check_achievements_and_award_stones(user, "comments", user.LifetimeTotalComments)
                
                # Queue database save
                self.queue_user_save(user)
                
                # Create event message (only show for upgrades or milestones)
                if upgrade_message or comment_stones > 0 or achievement_stones > 0:
                    idle_text = f" +{idle_sprites:.0f} idle sprites" if idle_sprites > 0 else ""
                    stones_text = ""
                    if comment_stones > 0:
                        stones_text += f" | +{comment_stones} upgrade stones ({comment_milestone_desc} milestone)"
                    if achievement_stones > 0:
                        stones_text += f" | +{achievement_stones} upgrade stones (achievements)"
                    
                    event_message = f"💬 Comment{upgrade_message}{idle_text}{stones_text}"
                    add_recent_event(self.database_file, user.UniqueID, event_message)
                
                if upgrade_message:
                    print(f"[COMMENT] {user.UserName}: {command_response}")
                elif comment_stones > 0:
                    print(f"[COMMENT MILESTONE] {user.UserName}: sent {comment_milestone_desc}, +{comment_stones} upgrade stone. {user.game_stats.UpgradeStones} Available.")
        else:
            # Still save profile for idle sprites
            self.queue_user_save(user)
    
    async def on_share(self, event: ShareEvent):
        """Handle share events with cooldown and multiplier activation"""
        current_time = datetime.now()
        user = self.get_or_create_user(event.user, "share")
        
        # Enhanced share information display
        share_type = getattr(event, 'share_type', 'unknown')
        share_target = getattr(event, 'share_target', 'unknown') 
        share_count = getattr(event, 'share_count', 0)
        follow_count = getattr(event, 'follow_count', 0)
        
        # Interpret share type
        share_type_map = {
            '0': 'Direct Message',
            '1': 'Social Platform', 
            '2': 'Copy Link',
            '3': 'Download',
            '-1': 'Unknown'
        }
        
        # Interpret share target  
        target_map = {
            '0': 'WhatsApp',
            '1': 'Facebook', 
            '2': 'Instagram',
            '3': 'Twitter/X',
            '4': 'Telegram',
            '5': 'SMS',
            '-1': 'External/Other'
        }
        
        share_type_desc = share_type_map.get(str(share_type), f'Type {share_type}')
        target_desc = target_map.get(str(share_target), f'Target {share_target}')
        
        print(f"[SHARE] {user.UserName} shared the stream to {target_desc} ({share_type_desc})")
        print(f"  Share details: Type={share_type}, Target={share_target}, Count={share_count}, Follows={follow_count}")
        send_share_event(user.UserName)
        
        # Calculate idle sprites
        idle_sprites, idle_seconds = user.calculate_idle_sprites(current_time)
        if idle_sprites > 0:
            idle_stone_msg = user.game_stats.add_sprites(idle_sprites, user.power_stones)
            
            # Check power stone achievements if stones were awarded
            if idle_stone_msg:
                power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                if power_stone_achievements > 0:
                    user.game_stats.UpgradeStones += power_stone_achievements
            
            # Display power stone rewards (but not for generic stones - reduce spam)
            if idle_stone_msg:
                should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                if should_display:
                    print(f"[POWER STONES] {user.UserName}: {display_message} (idle sprites)")
        
        # Process share
        user.Shares += 1
        user.LifetimeShares += 1  # Track lifetime total
        
        # Activate share bonus multiplier with countdown
        duration, multiplier_value = user.activate_share_bonus()
        
        # Check share milestones (with cooldown)
        share_stones, share_milestone_desc = user.check_share_milestones(current_time)
        
        # Check consecutive minute milestones
        time_stones = user.check_consecutive_minute_milestones(current_time)
        
        # Check achievements
        achievement_stones = self.check_achievements_and_award_stones(user, "shares", user.LifetimeShares)
        
        # Queue database save
        self.queue_user_save(user)
        
        # Create event message
        idle_text = f" +{idle_sprites:.0f} idle sprites" if idle_sprites > 0 else ""
        stones_text = ""
        if share_stones > 0:
            stones_text += f" | +{share_stones} upgrade stones"
        if achievement_stones > 0:
            stones_text += f" | +{achievement_stones} upgrade stones (achievements)"
        
        # Only print if milestone reached
        if share_stones > 0:
            print(f"[SHARE MILESTONE] {user.UserName}: sent {share_milestone_desc}, +{share_stones} upgrade stone. {user.game_stats.UpgradeStones} Available.")
        if achievement_stones > 0:
            print(f"[SHARE ACHIEVEMENT] {user.UserName}: +{achievement_stones} upgrade stones (achievements)")
        
        # Console shows share activation with countdown
        print(f"[SHARE] {user.UserName}: Share activated! +{multiplier_value:.1f}x bonus for {duration}s")
        
        # Update global stats
        update_global_stats(self.database_file, {"total_shares_all_users": 1})
    
    async def on_gift(self, event: GiftEvent):
        """Handle gift/diamond events"""
        current_time = datetime.now()
        user = self.get_or_create_user(event.user, "gift")
        
        # Calculate idle sprites
        idle_sprites, idle_seconds = user.calculate_idle_sprites(current_time)
        if idle_sprites > 0:
            idle_stone_msg = user.game_stats.add_sprites(idle_sprites, user.power_stones)
            
            # Check power stone achievements if stones were awarded
            if idle_stone_msg:
                power_stone_achievements = self.check_achievements_and_award_stones(user, "power_stones", 0)
                if power_stone_achievements > 0:
                    user.game_stats.UpgradeStones += power_stone_achievements
            
            # Display power stone rewards (but not for generic stones - reduce spam)
            if idle_stone_msg:
                should_display, display_message = user.power_stones.should_display_power_stone_reward(user.game_stats)
                if should_display:
                    print(f"[POWER STONES] {user.UserName}: {display_message} (idle sprites)")
        
        # Process gift
        diamond_count = event.gift.diamond_count
        gift_name = event.gift.name
        
        # Calculate sprite value for display (same formula as in store.py)
        # Use base multiplier * like multiplier (no combo/share bonuses for gifts)
        base_multiplier = user.game_stats.baseLikeMultiplier
        like_multiplier = user.game_stats.LikeMultiplier
        total_multiplier = base_multiplier * like_multiplier
        sprites_earned = 100 * total_multiplier * diamond_count
        
        # Award sprites and upgrade stones (receive_gift already adds diamonds to user.game_stats.diamonds)
        gift_message = user.receive_gift(diamond_count)
        
        # Check consecutive minute milestones
        time_stones = user.check_consecutive_minute_milestones(current_time)
        
        # Check achievements (diamonds already added in receive_gift method)
        achievement_stones = self.check_achievements_and_award_stones(user, "diamonds", user.LifetimeGifts)
        sprite_stones = self.check_achievements_and_award_stones(user, "sprites", user.game_stats.Sprites_Total)
        
        # Queue database save
        self.queue_user_save(user)
        
        # Create event message
        idle_text = f" +{idle_sprites:.0f} idle sprites" if idle_sprites > 0 else ""
        stones_text = f" | +{achievement_stones} upgrade stones" if achievement_stones > 0 else ""
        event_message = f"{gift_name}: {gift_message}{idle_text}{stones_text}"
        add_recent_event(self.database_file, user.UniqueID, event_message)
        
        safe_print(f"[GIFT] {user.UserName}: {diamond_count} diamonds -> {gift_message}")
        send_gift_event(user.UserName, gift_name, sprites_earned)
            
    
    def run(self):
        """Start the TikTok live client"""
        print(f"[STARTING] TikTok Game Handler for {self.streamer_username}")
        print(f"[DATABASE] File: {self.database_file}")
        try:
            self.client.run()
        finally:
            # Cleanup: stop the database queue
            asyncio.run(db_queue.stop())
            print(f"[DATABASE] Async queue stopped")

if __name__ == "__main__":
    handler = TikTokGameHandler(STREAMER_USERNAME)
    handler.run()