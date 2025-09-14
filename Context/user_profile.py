from datetime import datetime, timedelta
import time
from store import GameStore, UpgradeManager, RebirthManager, ShareManager
from json_db import upsert_db, get_user_profile, update_user_stats, add_recent_event
from discord_events import send_upgrade_event, send_evolution_event

# PowerStones class to manage different tiers of power stones
class PowerStones:

    def __init__(self):
        self.Generic = 0 #100 sprites = 1 generic stone
        self.Common = 0 #100 generic stones = 1 common stone
        self.Rare = 0 #100 generic stones = 1 Rare stone
        self.Epic = 0 #100 Rare stones = 1 Epic stone
        self.Legendary = 0 #100 Epic stones = 1 Legendary stone
    
    def add_stone(self, stone_type, amount=1):
        if hasattr(self, stone_type):
            setattr(self, stone_type, getattr(self, stone_type) + amount)
            # Check for auto-conversion after adding
            self.check_conversions()
    
    def get_total(self):
        return self.Generic + self.Common + self.Rare + self.Epic + self.Legendary
    
    def calculate_power_score(self):
        """Calculate total power score using weighted values for each stone tier"""
        # Power scoring system: Higher tiers are exponentially more valuable
        # Generic: 1 point each
        # Common: 100 points each (since 100 Generic = 1 Common)
        # Rare: 10,000 points each (since 100 Common = 1 Rare) 
        # Epic: 1,000,000 points each (since 100 Rare = 1 Epic)
        # Legendary: 100,000,000 points each (since 100 Epic = 1 Legendary)
        
        score = 0
        score += self.Generic * 1
        score += self.Common * 100
        score += self.Rare * 10000
        score += self.Epic * 1000000
        score += self.Legendary * 100000000
        
        return score
    
    def get_highest_tier_stone(self):
        """Get the highest tier stone the user has (for primary ranking)"""
        if self.Legendary > 0:
            return ("Legendary", self.Legendary)
        elif self.Epic > 0:
            return ("Epic", self.Epic)
        elif self.Rare > 0:
            return ("Rare", self.Rare)
        elif self.Common > 0:
            return ("Common", self.Common)
        elif self.Generic > 0:
            return ("Generic", self.Generic)
        else:
            return ("None", 0)
    
    def get_power_stone_display(self):
        """Get formatted power stone display string"""
        return f"G:{self.Generic} | C:{self.Common} | R:{self.Rare} | E:{self.Epic} | L:{self.Legendary}"
    
    def check_conversions(self):
        """Auto-convert power stones when reaching 100"""
        conversions = []
        
        # Generic -> Common (100 generic = 1 common)
        if self.Generic >= 100:
            common_gained = self.Generic // 100
            self.Common += common_gained
            self.Generic = self.Generic % 100
            conversions.append(f"+{common_gained} Common")
        
        # Common -> Rare (100 common = 1 rare)
        if self.Common >= 100:
            rare_gained = self.Common // 100
            self.Rare += rare_gained
            self.Common = self.Common % 100
            conversions.append(f"+{rare_gained} Rare")
        
        # Rare -> Epic (100 rare = 1 epic)
        if self.Rare >= 100:
            epic_gained = self.Rare // 100
            self.Epic += epic_gained
            self.Rare = self.Rare % 100
            conversions.append(f"+{epic_gained} Epic")
        
        # Epic -> Legendary (100 epic = 1 legendary)
        if self.Epic >= 100:
            legendary_gained = self.Epic // 100
            self.Legendary += legendary_gained
            self.Epic = self.Epic % 100
            conversions.append(f"+{legendary_gained} Legendary")
        
        return conversions
    
    def should_display_power_stone_reward(self, game_stats):
        """
        Determine if power stone reward should be displayed based on tiered system.
        Rules:
        - Show every 10th stone until reaching higher tier
        - Once higher tier reached, only show that tier's progress
        - Returns (should_display, message) tuple
        """
        # Determine current highest tier user has
        current_highest_tier = "Generic"
        if self.Legendary > 0:
            current_highest_tier = "Legendary"
        elif self.Epic > 0:
            current_highest_tier = "Epic"
        elif self.Rare > 0:
            current_highest_tier = "Rare"
        elif self.Common > 0:
            current_highest_tier = "Common"
        
        # Update display tier if we've reached a new tier
        if current_highest_tier != game_stats.power_stone_display_tier:
            game_stats.power_stone_display_tier = current_highest_tier
            # Reset display counters for new tier
            game_stats.power_stone_last_displayed[current_highest_tier] = 0
        
        # Get current stone count for the display tier
        current_tier_stones = getattr(self, current_highest_tier)
        last_displayed = game_stats.power_stone_last_displayed[current_highest_tier]
        
        # Check if we should display (every 10th stone, or first stone of new tier)
        stones_to_check = current_tier_stones // 10
        
        if stones_to_check > last_displayed or (current_tier_stones > 0 and last_displayed == 0):
            # Update last displayed count
            game_stats.power_stone_last_displayed[current_highest_tier] = stones_to_check
            
            # Create display message
            if current_tier_stones == 1 and current_highest_tier != "Generic":
                message = f"First {current_highest_tier} stone!"
            else:
                message = f"{current_tier_stones} {current_highest_tier} stones"
                
            return True, message
        
        return False, ""

# Achievements class to track all user accomplishments
class Achievements:
    def __init__(self):
        # Power Stone achievements
        self.FirstGeneric = False
        self.First_10_Generic = False
        self.First_50_Generic = False
        self.FirstCommon = False
        self.First_10_Common = False
        self.First_50_Common = False
        self.FirstRare = False
        self.First_10_Rare = False
        self.First_50_Rare = False
        self.FirstEpic = False
        self.First_10_Epic = False
        self.First_50_Epic = False
        self.FirstLegendary = False
        self.First_10_Legendary = False
        self.First_50_Legendary = False
        
        # Basic interaction achievements
        self.FirstLike = False
        self.FirstShare = False
        self.Followed = False
        
        # Like milestone achievements
        self.First_50_Likes = False
        self.First_100_Likes = False
        self.First_250_Likes = False
        self.First_500_Likes = False
        self.First_1000_Likes = False
        self.First_2500_Likes = False
        self.First_5000_Likes = False
        self.First_7500_Likes = False
        self.First_10000_Likes = False
        self.First_12500_Likes = False
        self.First_15000_Likes = False
        self.First_25000_Likes = False
        self.First_50000_Likes = False
        self.First_100000_Likes = False
        
        # Comment milestone achievements (10, 25, 50, 100, 250, 500, 1000, 1250, 1500, 2500, 5000, 10000)
        self.First_Comment = False
        self.First_10_Comments = False
        self.First_25_Comments = False
        self.First_50_Comments = False
        self.First_100_Comments = False
        self.First_250_Comments = False
        self.First_500_Comments = False
        self.First_1000_Comments = False
        self.First_1250_Comments = False
        self.First_1500_Comments = False
        self.First_2500_Comments = False
        self.First_5000_Comments = False
        self.First_10000_Comments = False
        
        # Time watched achievements (30 sec, 1min, 2min, 5min, 10min, 30min, 1hr, 2hr, 5hrs, 10hrs)
        self.First_30_Seconds = False
        self.First_1_Minute = False
        self.First_2_Minutes = False
        self.First_5_Minutes = False
        self.First_10_Minutes = False
        self.First_30_Minutes = False
        self.First_1_Hour = False
        self.First_2_Hours = False
        self.First_5_Hours = False
        self.First_10_Hours = False
        
        # Upgrade achievements (5, 10, 20, 30, 50, 100, 250, 500, 1000)
        self.First_Upgrade = False
        self.First_5_Upgrades = False
        self.First_10_Upgrades = False
        self.First_20_Upgrades = False
        self.First_30_Upgrades = False
        self.First_50_Upgrades = False
        self.First_100_Upgrades = False
        self.First_250_Upgrades = False
        self.First_500_Upgrades = False
        self.First_1000_Upgrades = False
        
        # Sprite achievements (250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000, 1250000, 1500000, 1750000, 2000000)
        self.first_100_sprites = False
        self.first_250_sprites = False
        self.first_500_sprites = False
        self.first_750_sprites = False
        self.first_1000_sprites = False
        self.first_1500_sprites = False
        self.first_2000_sprites = False
        self.first_2500_sprites = False
        self.first_5000_sprites = False
        self.first_7500_sprites = False
        self.first_10000_sprites = False
        self.first_12500_sprites = False
        self.first_15000_sprites = False
        self.first_20000_sprites = False
        self.first_25000_sprites = False
        self.first_50000_sprites = False
        self.first_100000_sprites = False
        self.first_250000_sprites = False
        self.first_500000_sprites = False
        self.first_1000000_sprites = False
        self.first_1250000_sprites = False
        self.first_1500000_sprites = False
        self.first_1750000_sprites = False
        self.first_2000000_sprites = False
        
        # Combo mode achievements
        self.FirstComboStage1 = False  # Enter stage 1 combo (100+ likes/min)
        self.FirstComboStage2 = False  # Enter stage 2 combo (200+ likes/min)
        self.FirstComboStage3 = False  # Enter stage 3 combo (300+ likes/min)
        self.ComboOneMintue = False    # Maintain combo mode for 1+ minutes
        
        # Evolution count achievements
        self.FirstEvolution = False    # Complete first evolution
        self.SecondEvolution = False   # Complete second evolution  
        self.FifthEvolution = False    # Complete 5th evolution
        self.SeventhEvolution = False  # Complete 7th evolution
        self.TenthEvolution = False    # Complete 10th evolution
        
        # High-value evolution achievements (evolving with large sprite amounts)
        self.Evolution_2M_Sprites = False   # Evolve with 2M+ sprites
        self.Evolution_3M_Sprites = False   # Evolve with 3M+ sprites
        self.Evolution_5M_Sprites = False   # Evolve with 5M+ sprites
        self.Evolution_10M_Sprites = False  # Evolve with 10M+ sprites
        self.Evolution_15M_Sprites = False  # Evolve with 15M+ sprites
        self.Evolution_25M_Sprites = False  # Evolve with 25M+ sprites
        self.Evolution_50M_Sprites = False  # Evolve with 50M+ sprites
        self.Evolution_75M_Sprites = False  # Evolve with 75M+ sprites
        self.Evolution_100M_Sprites = False # Evolve with 100M+ sprites
        
        # Diamond achievements
        self.First_1000_Diamonds = False   # Receive 1000 diamonds total
        self.First_5000_Diamonds = False   # Receive 5000 diamonds total
        self.First_10000_Diamonds = False  # Receive 10000 diamonds total
        
        # Meta achievement achievements (5, 10, 15, 20, etc. - going up to max possible achievements)
        self.First_5_achievements = False
        self.First_10_achievements = False
        self.First_15_achievements = False
        self.First_20_achievements = False
        self.First_25_achievements = False
        self.First_30_achievements = False
        self.First_40_achievements = False
        self.First_50_achievements = False
        self.First_75_achievements = False
        self.First_100_achievements = False
    
    def unlock_achievement(self, achievement_name):
        if hasattr(self, achievement_name):
            setattr(self, achievement_name, True)
            return True
        return False
    
    def count_unlocked(self):
        """Count how many achievements have been unlocked"""
        # Count only boolean achievement attributes that are True
        return sum(1 for attr in dir(self) 
                  if not attr.startswith('_') 
                  and not callable(getattr(self, attr))
                  and isinstance(getattr(self, attr), bool)
                  and getattr(self, attr) == True)
    
    def get_total_possible_achievements(self):
        """Get total number of possible achievements (fixed count)"""
        # Count predefined achievements (manually counted from __init__)
        # Original: 81 + New achievements: 21 = 102
        # New achievements added:
        # - 4 new sprite milestones (1.25M, 1.5M, 1.75M, 2M)
        # - 5 evolution count achievements (1st, 2nd, 5th, 7th, 10th)
        # - 9 high-value evolution achievements (2M-100M sprites)
        # - 3 diamond achievements (1K, 5K, 10K)
        predefined_count = 102  # Updated count including new achievements
        
        # Count dynamic milestone achievements that can be created
        # From main.py achievement_milestones:
        # likes: [1, 50, 100, 250, 500, 1000, 2500, 5000, 7500, 10000, 12500, 15000, 25000, 50000, 100000] = 15
        # comments: [1, 10, 25, 50, 100, 250, 500, 1000, 1250, 1500, 2500, 5000, 10000] = 13
        # sprites: [100, 250, 500, 750, 1000, 1500, 2000, 2500, 5000, 7500, 10000, 12500, 15000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000, 1250000, 1500000, 1750000, 2000000] = 24 (+4)
        # shares: [1, 5, 10, 20, 50, 100] = 6
        # diamonds: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000] = 11 (+3)
        # Plus basic achievements: first_sprite, first_diamond = 2
        dynamic_count = 15 + 13 + 24 + 6 + 11 + 2  # = 71 (+7 from before)
        
        return predefined_count + dynamic_count  # 102 + 71 = 173
    
    def get_achievement_progress(self):
        """Get achievement progress as (unlocked, total)"""
        unlocked = self.count_unlocked()
        total = self.get_total_possible_achievements()
        return unlocked, total

# GameStats class to handle all game-related statistics and progression
class GameStats:
    def __init__(self):
        # Core game currency and stats
        self.diamonds = 0  # gifts provided
        self.Sprites_Total = 0  # main growth token
        self.UpgradeStones = 0  # currency for upgrades
        
        # Multipliers
        self.LikeMultiplier = 1.0  # sprites per like
        self.IdleMultiplier = 0.0  # sprites over time (starts at 0, needs first upgrade)
        self.ShareMultiplier = 1.0  # bonus multiplier from shares
        
        # Upgrade tracking
        self.UpgradesPurchased = 0
        self.MultiPurchased = 0
        self.IdlePurchased = 0
        
        # Base multipliers (persistent through evolution, upgradeable only with evolution stones)
        self.baseLikeMultiplier = 1.0  # base multiplier for sprite calculations (starts 1.0)
        self.baseIdleMultiplier = 1.0  # base multiplier for idle calculations (starts 1.0)
        self.baseShareMultiplier = 1.0  # base share multiplier (starts 1.0)
        self.baseComboMultiplier = 1.0  # base combo multiplier (starts 1.0)
        self.baseUpgradeStonesStart = 0  # starting stones after rebirth
        self.Evolved = 0  # number of times evolved/rebirthed (legacy - kept for compatibility)
        
        # Evolution tracking (persistent, never reset)
        self.evolution_stones_collected = 0  # Total evolution stones collected across all evolutions
        self.evolution_number = 0  # Current evolution number (0 = first time, 1 = first evolution, etc.)
        self.current_evolution_stones = 0  # Stones that will be gained from current evolution
        
        # Activity tracking
        self.Combo_mode = False
        self.Challenges_Won = 0
        
        # Combo tier tracking
        self.combo_tier_reached = 0  # Highest combo tier reached (0=none, 1=100+, 2=200+, 3=300+)
        self.combo_start_time = None  # When combo mode started
        self.combo_duration_stone_awarded = False  # Has 1-minute combo stone been awarded
        
        # New upgrade stone milestone tracking
        self.likes_stones_earned = 0  # Track which tier (0-100 or 100-200)
        self.comments_stones_earned = 0
        self.shares_milestone_progress = 0
        self.watch_time_milestone_progress = 0
        
        # Consecutive time milestone tracking
        self.consecutive_minutes_watched = 0  # Minutes of consecutive watching
        self.last_minute_milestone = 0  # Last awarded minute milestone
        
        # Share multiplier system
        self.share_start_time = None  # When share was activated
        self.share_duration_seconds = 0  # How long share lasts
        self.share_multiplier_bonus = 0.0  # Share multiplier value (added to like multiplier)
        self.share_active = False  # Is share currently active
        
        # Power stone display tracking (tiered system)
        self.power_stone_display_tier = "Generic"  # Current display tier: Generic, Common, Rare, Epic, Legendary
        self.power_stone_last_displayed = {"Generic": 0, "Common": 0, "Rare": 0, "Epic": 0, "Legendary": 0}
    
    def add_sprites(self, amount, power_stones=None):
        self.Sprites_Total += amount
        
        # Award power stones: 100 sprites = 1 generic stone
        if power_stones and amount > 0:
            generic_stones_to_award = int(amount // 100)
            if generic_stones_to_award > 0:
                power_stones.Generic += generic_stones_to_award
                conversions = power_stones.check_conversions()
                
                # Return power stone info for display
                stone_message = f"+{generic_stones_to_award} Generic"
                if conversions:
                    stone_message += f" (converted: {', '.join(conversions)})"
                return stone_message
        return None
    
    def can_evolve(self):
        return self.Sprites_Total >= 1000000
    
    def evolve(self):
        if self.can_evolve():
            evolution_bonus = self.Sprites_Total // 1000000
            self.baseLikeMultiplier += evolution_bonus
            self.Sprites_Total = 0  # Reset sprites
            self.Evolved += 1
            return True
        return False

# StreamActivity class to handle real-time stream interactions
class StreamActivity:
    def __init__(self, stream_id):
        self.Stream_id = stream_id
        self.MostRecentEvent = datetime.now()
        self.Activity = []  # Last minute of activity
        self.ShareTime = None  # When share multiplier expires
        self.shared_State = False
        self.sprite_history = []  # Track sprites earned over time for power level
        
        # Per-second tracking (last minute only)
        self.sprites_per_second_history = []  # List of (timestamp, sprites) tuples
        self.clicks_per_second_history = []   # List of (timestamp, click_count) tuples
    
    def log_event(self, event_type):
        self.MostRecentEvent = datetime.now()
        self.Activity.append({'type': event_type, 'timestamp': self.MostRecentEvent})
        # Keep only last minute of activity
        one_minute_ago = datetime.now().timestamp() - 60
        self.Activity = [a for a in self.Activity if a['timestamp'].timestamp() > one_minute_ago]
    
    def log_sprites(self, sprite_count):
        """Log sprites earned for power level calculation"""
        current_time = datetime.now()
        self.sprite_history.append({'sprites': sprite_count, 'timestamp': current_time})
        # Keep only last minute of sprite history
        one_minute_ago = current_time.timestamp() - 60
        self.sprite_history = [s for s in self.sprite_history if s['timestamp'].timestamp() > one_minute_ago]
        
        # Also track for sprites per second calculation
        self.sprites_per_second_history.append((current_time.timestamp(), sprite_count))
        self.sprites_per_second_history = [(t, s) for t, s in self.sprites_per_second_history if t > one_minute_ago]
    
    def log_click(self, click_count=1):
        """Log clicks/likes for clicks per second calculation"""
        current_time = datetime.now()
        self.clicks_per_second_history.append((current_time.timestamp(), click_count))
        # Keep only last minute
        one_minute_ago = current_time.timestamp() - 60
        self.clicks_per_second_history = [(t, c) for t, c in self.clicks_per_second_history if t > one_minute_ago]
    
    def get_sprites_per_second(self):
        """Calculate sprites per second based on last minute of data"""
        if not self.sprites_per_second_history:
            return 0.0
        total_sprites = sum(sprites for _, sprites in self.sprites_per_second_history)
        return total_sprites / 60.0
    
    def get_clicks_per_second(self):
        """Calculate clicks per second based on last minute of data"""
        if not self.clicks_per_second_history:
            return 0.0
        total_clicks = sum(clicks for _, clicks in self.clicks_per_second_history)
        return total_clicks / 60.0
    
    def is_combo_mode(self):
        return len([a for a in self.Activity if a['type'] == 'like']) > 100

# Main UserProfile class using composition
class UserProfile:
    def __init__(self, UserName, Profile, UniqueID, Likes, stream_id):
        # Basic user info
        self.UserName = UserName
        self.UniqueID = UniqueID
        self.Profile = Profile
        
        # Social stats (current evolution only)
        self.Likes = Likes
        self.Comments = 0
        self.Shares = 0
        self.TotalComments = 0
        
        # Lifetime stats (persistent across all evolutions)
        self.LifetimeLikes = Likes
        self.LifetimeComments = 0
        self.LifetimeShares = 0
        self.LifetimeTotalComments = 0
        self.LifetimeGifts = 0
        
        # Following system
        self.Following = False
        self.HasFollowed = False  # can only follow once for bonus
        self.FollowingBonus = 1  # +1 idle multiplier when following
        
        # Timestamps
        self.BirthTime = datetime.now()  # when profile was created
        self.JoinedTime = [datetime.now(), stream_id]  # current stream join time
        
        # Composition: Use separate classes for different concerns
        self.game_stats = GameStats()
        self.achievements = Achievements()
        self.power_stones = PowerStones()
        self.stream_activity = StreamActivity(stream_id)
    
    def add_like(self):
        self.Likes += 1
        sprites_earned = self.game_stats.LikeMultiplier
        if self.Following:
            sprites_earned += self.FollowingBonus
        self.game_stats.add_sprites(sprites_earned)
        self.stream_activity.log_event('like')
        
        # Check for combo mode
        if self.stream_activity.is_combo_mode():
            self.game_stats.Combo_mode = True
    
    def follow_streamer(self):
        if not self.HasFollowed:
            self.Following = True
            self.HasFollowed = True
            # Following adds +1 to idle multiplier, then applies 2x follow bonus
            self.game_stats.IdleMultiplier += 1.0
            self.achievements.unlock_achievement('Followed')
    
    def share_stream(self):
        self.Shares += 1
        self.stream_activity.shared_State = True
        # Share multiplier lasts for a certain time
        self.stream_activity.ShareTime = datetime.now().timestamp() + 300  # 5 minutes
        self.stream_activity.log_event('share')
    
    def get_user_summary(self):
        return {
            'username': self.UserName,
            'likes': self.Likes,
            'sprites': self.game_stats.Sprites_Total,
            'evolution_level': self.game_stats.Evolved,
            'total_power_stones': self.power_stones.get_total(),
            'following': self.Following,
            'combo_mode': self.game_stats.Combo_mode,
            'achievements_unlocked': self.achievements.count_unlocked()
        }
    
    # Store integration methods
    def process_chat_command(self, command, ranking_callback=None):
        """Process chat commands for upgrades and profile display"""
        command = command.strip().lower()
        
        if command.startswith('#profile'):
            return self.get_profile_display(ranking_callback)
        elif command.startswith('#usemulti'):
            try:
                amount = int(command.split()[1])
                success, message = UpgradeManager.upgrade_like_multiplier(self, amount)
                
                if success:
                    # Send upgrade event to Discord upgrade-events channel
                    send_upgrade_event(
                        username=self.UserName,
                        upgrade_type="like", 
                        amount=amount,
                        new_value=self.game_stats.LikeMultiplier,
                        stones_used=amount,
                        stones_remaining=self.game_stats.UpgradeStones,
                        current_sprites=self.game_stats.Sprites_Total
                    )
                
                return message
            except (IndexError, ValueError):
                return "Usage: #usemulti [amount]"
        elif command.startswith('#useidle'):
            try:
                amount = int(command.split()[1])
                success, message = UpgradeManager.upgrade_idle_multiplier(self, amount)
                
                if success:
                    # Send upgrade event to Discord upgrade-events channel
                    send_upgrade_event(
                        username=self.UserName,
                        upgrade_type="idle", 
                        amount=amount,
                        new_value=self.game_stats.IdleMultiplier,
                        stones_used=amount,
                        stones_remaining=self.game_stats.UpgradeStones,
                        current_sprites=self.game_stats.Sprites_Total
                    )
                
                return message
            except (IndexError, ValueError):
                return "Usage: #useidle [amount]"
        elif command.startswith('#useshare'):
            try:
                amount = int(command.split()[1])
                success, message = UpgradeManager.upgrade_share_multiplier(self, amount)
                
                if success:
                    # Send upgrade event to Discord upgrade-events channel
                    send_upgrade_event(
                        username=self.UserName,
                        upgrade_type="share", 
                        amount=amount,
                        new_value=self.game_stats.ShareMultiplier,
                        stones_used=amount,
                        stones_remaining=self.game_stats.UpgradeStones,
                        current_sprites=self.game_stats.Sprites_Total
                    )
                
                return message
            except (IndexError, ValueError):
                return "Usage: #useshare [amount]"
        elif command.startswith('#evolve') or command.startswith('#rebirth'):
            try:
                parts = command.split()
                if len(parts) < 2:
                    from store import GameStore
                    available_stones = GameStore.calculate_evolution_stones(self.game_stats.Sprites_Total)
                    return f"Usage: #evolve [like/idle/share/combo/stones] | Available: {available_stones} evolution stones (uses ALL)"
                
                choice = parts[1].lower()
                sprites_before = self.game_stats.Sprites_Total
                success, message = self.attempt_rebirth(choice)
                
                if success:
                    # Send evolution event to Discord upgrade-events channel
                    # Calculate the permanent bonus based on evolution type and stones used
                    stones_used = self.game_stats.current_evolution_stones
                    permanent_bonus = stones_used * 1.0  # Most evolutions give 1.0x per stone
                    if choice in ['share', 'combo']:
                        permanent_bonus = stones_used * 0.25  # These give 1.25x per stone (0.25 bonus)
                    
                    send_evolution_event(
                        username=self.UserName,
                        evolution_type=choice,
                        new_level=self.game_stats.evolution_number,
                        permanent_bonus=permanent_bonus,
                        sprites_before=sprites_before,
                        current_sprites=self.game_stats.Sprites_Total
                    )
                
                return message
            except (IndexError, ValueError):
                from store import GameStore
                available_stones = GameStore.calculate_evolution_stones(self.game_stats.Sprites_Total)
                return f"Usage: #evolve [like/idle/share/combo/stones] | Available: {available_stones} evolution stones (uses ALL)"
        else:
            return "Unknown command"
    
    def get_profile_display(self, ranking_callback=None):
        """Generate profile display string for chat"""
        # Calculate user ranking using callback or fallback to mock
        if ranking_callback:
            try:
                user_rank, total_players = ranking_callback(self.UniqueID, self.power_stones)
                ranking = f"{user_rank}/{total_players}"
            except:
                ranking = "1/1"  # Fallback on error
        else:
            ranking = f"{hash(self.UniqueID) % 1000 + 1}/1234"  # Mock ranking
        
        # Get power stone display and highest tier
        power_stone_display = self.power_stones.get_power_stone_display()
        highest_tier, highest_count = self.power_stones.get_highest_tier_stone()
        power_score = self.power_stones.calculate_power_score()
        
        return (f"@{self.UserName} | {power_stone_display} | "
                f"Power Score: {power_score:,} | "
                f"Highest: {highest_count} {highest_tier} | "
                f"Ranking: {ranking} players | "
                f"Sprites: {self.game_stats.Sprites_Total:,} | "
                f"Evolution: {self.game_stats.Evolved}")
    
    def receive_gift(self, diamond_count):
        """Process gift/diamond received from user"""
        gift_message = GameStore.process_gift(self, diamond_count)
        return gift_message
    
    def attempt_rebirth(self, choice):
        """Attempt to perform rebirth/evolution using ALL available evolution stones"""
        return RebirthManager.perform_rebirth(self, choice)
    
    def can_rebirth(self):
        """Check if user can rebirth"""
        return GameStore.can_rebirth(self)
    
    def activate_share(self):
        """Activate share multiplier"""
        return ShareManager.activate_share(self)
    
    def check_share_status(self):
        """Check if share multiplier is active and handle expiration"""
        return ShareManager.check_share_expired(self)
    
    def activate_share_bonus(self):
        """Activate share bonus multiplier with countdown"""
        from store import GameStore
        
        # Calculate share duration and multiplier based on upgrades
        duration = GameStore.calculate_share_duration(self.game_stats.UpgradesPurchased)
        multiplier_value = GameStore.calculate_share_multiplier_value(self.game_stats.UpgradesPurchased)
        
        # Set share system values
        current_time = datetime.now()
        self.game_stats.share_start_time = current_time.timestamp()
        self.game_stats.share_duration_seconds = duration
        self.game_stats.share_multiplier_bonus = multiplier_value - 1.0  # Subtract 1 since we add this to like multiplier
        self.game_stats.share_active = True
        
        return duration, multiplier_value
    
    def get_share_countdown(self):
        """Get remaining seconds on share multiplier"""
        if not self.game_stats.share_active or not self.game_stats.share_start_time:
            return 0
        
        current_time = datetime.now().timestamp()
        elapsed = current_time - self.game_stats.share_start_time
        remaining = max(0, self.game_stats.share_duration_seconds - elapsed)
        
        # Deactivate if expired
        if remaining <= 0:
            self.game_stats.share_active = False
            self.game_stats.share_multiplier_bonus = 0.0
            self.game_stats.share_start_time = None
            
        return int(remaining)
    
    def get_total_like_multiplier(self, likes_per_minute=0, current_time=None):
        """Get total sprite multiplier: (base_multiplier * combo_state * share_state * like_multiplier)"""
        if current_time is None:
            current_time = datetime.now()
            
        # Base multiplier = persistent base multiplier (upgradeable only with evolution stones)
        base_multiplier = self.game_stats.baseLikeMultiplier
        
        # Combo state (tier 1 always 1.0x, tiers 2+ get evolution bonus)
        combo_state = 1.0
        current_tier = 0
        evolution_bonus = (self.game_stats.baseComboMultiplier - 1.0) * 0.5  # Each evolution stone = +0.5
        
        if likes_per_minute >= 300:
            # Tier 4: 3.0 + evolution bonus
            combo_state = 3.0 + evolution_bonus
            current_tier = 3
        elif likes_per_minute >= 200:
            # Tier 3: 2.5 + evolution bonus
            combo_state = 2.5 + evolution_bonus
            current_tier = 2
        elif likes_per_minute >= 100:
            # Tier 2: 2.0 + evolution bonus
            combo_state = 2.0 + evolution_bonus
            current_tier = 1
        # Tier 1 (1-99 likes) stays 1.0 always (no evolution bonus)
        
        # Share state (simple: 2x when active, 1x when inactive)
        share_state = 1.0
        if self.game_stats.share_active and self.get_share_countdown() > 0:
            # Share gives 2x base multiplier, upgraded by evolution stones if any
            share_state = 2.0 * self.game_stats.baseShareMultiplier
        
        # Like multiplier = current evolution's upgrade multiplier (resets on evolution)
        like_multiplier = self.game_stats.LikeMultiplier
        
        # Track combo state changes
        was_combo_mode = self.game_stats.Combo_mode
        self.game_stats.Combo_mode = likes_per_minute >= 100
        
        # Handle combo start/end timing
        if self.game_stats.Combo_mode and not was_combo_mode:
            # Just entered combo mode
            self.game_stats.combo_start_time = current_time
            self.game_stats.combo_duration_stone_awarded = False
        elif not self.game_stats.Combo_mode and was_combo_mode:
            # Just exited combo mode
            self.game_stats.combo_start_time = None
            self.game_stats.combo_tier_reached = 0
            self.game_stats.combo_duration_stone_awarded = False
        
        # Formula: (base_multiplier * combo_state * share_state * like_multiplier)
        # This will be multiplied by likes_sent in the calling function
        total_multiplier = base_multiplier * combo_state * share_state * like_multiplier
        return total_multiplier, base_multiplier, combo_state, share_state, like_multiplier, current_tier
    
    def get_effective_idle_multiplier(self):
        """Get effective idle multiplier with 2x follow bonus"""
        base_idle = self.game_stats.IdleMultiplier
        follow_bonus = 2.0 if self.Following else 1.0
        effective_idle = base_idle * follow_bonus
        return effective_idle, base_idle, follow_bonus
    
    # New upgrade stone milestone system
    def check_like_milestones(self):
        """Check and award upgrade stones based on like milestones with linear system"""
        stones_awarded = 0
        milestone_desc = ""
        
        # Linear milestone system: 100 → 200 → 300 → 400, etc.
        current_likes = self.Likes
        stones_earned = self.game_stats.likes_stones_earned
        
        # Calculate which tier we're in and how many stones to award
        tier_num = stones_earned // 100  # Which tier (0-based): 0=first 100 stones, 1=second 100, etc.
        stones_in_current_tier = stones_earned % 100  # How many stones earned in current tier
        milestone_size = 100 + (tier_num * 100)  # Tier 1: 100, Tier 2: 200, Tier 3: 300, etc.
        
        # Calculate likes needed to start this tier
        likes_needed_for_previous_tiers = 0
        for i in range(tier_num):
            likes_needed_for_previous_tiers += (100 + i * 100) * 100  # Each tier has 100 stones
        
        # How many likes into current tier
        likes_in_current_tier = max(0, current_likes - likes_needed_for_previous_tiers)
        
        # How many stones can we earn in current tier based on likes?
        stones_possible_in_tier = min(100, likes_in_current_tier // milestone_size)
        
        if stones_possible_in_tier > stones_in_current_tier:
            stones_to_award = stones_possible_in_tier - stones_in_current_tier
            stones_awarded += stones_to_award
            self.game_stats.likes_stones_earned = stones_earned + stones_to_award
            milestone_desc = f"{current_likes} likes"
        
        if stones_awarded > 0:
            self.game_stats.UpgradeStones += stones_awarded
            return stones_awarded, milestone_desc
        return 0, ""
    
    def check_comment_milestones(self):
        """Check and award upgrade stones based on comment milestones - every 3 comments = 1 stone"""
        stones_awarded = 0
        milestone_desc = ""
        
        # First 100 stones: every 3 valid comments = 1 stone
        if self.game_stats.comments_stones_earned < 100:
            milestone_progress = self.TotalComments // 3
            if milestone_progress > self.game_stats.comments_stones_earned:
                stones_to_award = milestone_progress - self.game_stats.comments_stones_earned
                stones_awarded += stones_to_award
                self.game_stats.comments_stones_earned = milestone_progress
                milestone_desc = f"{self.TotalComments} comments"
        
        # Next 100 stones: every 6 comments = 1 stone
        elif self.game_stats.comments_stones_earned < 200:
            # Calculate comments beyond first 300 (100 stones * 3 comments)
            excess_comments = max(0, self.TotalComments - 300)
            milestone_progress = 100 + (excess_comments // 6)
            if milestone_progress > self.game_stats.comments_stones_earned:
                stones_to_award = milestone_progress - self.game_stats.comments_stones_earned
                stones_awarded += stones_to_award
                self.game_stats.comments_stones_earned = milestone_progress
                milestone_desc = f"{self.TotalComments} comments"
        
        if stones_awarded > 0:
            self.game_stats.UpgradeStones += stones_awarded
            return stones_awarded, milestone_desc
        return 0, ""
    
    def check_share_milestones(self, current_time=None):
        """Check and award upgrade stones based on share milestones with cooldown"""
        if current_time is None:
            current_time = datetime.now()
        
        stones_awarded = 0
        milestone_desc = ""
        
        # Every 3 shares = 1 upgrade stone (with 1 minute cooldown)
        milestone_progress = self.Shares // 3
        if milestone_progress > self.game_stats.shares_milestone_progress:
            # Check cooldown
            if (not hasattr(self, 'last_share_stone_time') or 
                current_time - self.last_share_stone_time >= timedelta(minutes=1)):
                
                stones_to_award = milestone_progress - self.game_stats.shares_milestone_progress
                stones_awarded += stones_to_award
                self.game_stats.shares_milestone_progress = milestone_progress
                self.last_share_stone_time = current_time
                milestone_desc = f"{self.Shares} shares"
        
        if stones_awarded > 0:
            self.game_stats.UpgradeStones += stones_awarded
            return stones_awarded, milestone_desc
        return 0, ""
    
    def check_watch_time_milestones(self, minutes_watched):
        """Check and award upgrade stones based on watch time (5 min = 1 stone, +2 if following)"""
        stones_awarded = 0
        milestone_progress = minutes_watched // 5
        
        if milestone_progress > self.game_stats.watch_time_milestone_progress:
            stones_to_award = milestone_progress - self.game_stats.watch_time_milestone_progress
            base_stones = stones_to_award
            
            # Double stones if following
            if self.Following:
                stones_to_award *= 3  # Base + 2 extra = 3x total
            
            stones_awarded += stones_to_award
            self.game_stats.watch_time_milestone_progress = milestone_progress
            self.game_stats.UpgradeStones += stones_awarded
            
            return stones_awarded, base_stones
        return 0, 0
    
    def check_consecutive_minute_milestones(self, current_time=None):
        """Check consecutive minute milestones - award +1 upgrade stone per consecutive minute"""
        if current_time is None:
            current_time = datetime.now()
        
        # Calculate time since last event
        if hasattr(self, 'last_event_time') and self.last_event_time:
            if isinstance(self.last_event_time, str):
                last_time = datetime.fromisoformat(self.last_event_time.replace('Z', '+00:00'))
            else:
                last_time = self.last_event_time
        else:
            # No previous event - reset consecutive watching
            self.game_stats.consecutive_minutes_watched = 0
            self.game_stats.last_minute_milestone = 0
            return 0
        
        time_diff = current_time - last_time
        minutes_since_last_event = time_diff.total_seconds() / 60
        
        # If more than 1.5 minutes since last interaction, reset consecutive watching
        if minutes_since_last_event > 1.5:
            self.game_stats.consecutive_minutes_watched = 0
            self.game_stats.last_minute_milestone = 0
            return 0
        
        # If they interacted within the grace period, update consecutive minutes
        # Add the minutes since last event to consecutive count
        self.game_stats.consecutive_minutes_watched += minutes_since_last_event
        
        # Check if we've hit new minute milestones
        current_full_minutes = int(self.game_stats.consecutive_minutes_watched)
        stones_awarded = 0
        
        # Award stones for each full minute beyond what we've already awarded
        if current_full_minutes > self.game_stats.last_minute_milestone:
            stones_to_award = current_full_minutes - self.game_stats.last_minute_milestone
            stones_awarded = stones_to_award
            self.game_stats.UpgradeStones += stones_awarded
            self.game_stats.last_minute_milestone = current_full_minutes
            
            if stones_awarded > 0:
                print(f"[TIME MILESTONE] {self.UserName}: Watched stream {current_full_minutes} minute{'s' if current_full_minutes > 1 else ''}. +{stones_awarded} upgrade stone. {self.game_stats.UpgradeStones} Available.")
        
        return stones_awarded
    
    def calculate_idle_sprites(self, current_time=None):
        """Calculate sprites earned from idle time since last event"""
        if current_time is None:
            current_time = datetime.now()
        
        # Parse last event time
        if hasattr(self, 'last_event_time') and self.last_event_time:
            if isinstance(self.last_event_time, str):
                last_time = datetime.fromisoformat(self.last_event_time.replace('Z', '+00:00'))
            else:
                last_time = self.last_event_time
        else:
            last_time = current_time  # No idle time if no previous event
        
        # Calculate seconds elapsed
        time_diff = current_time - last_time
        seconds_elapsed = max(1, int(time_diff.total_seconds()))  # Minimum 1 second
        
        # Use the same multiplier system as likes: base_multiplier * combo_state * share_state * idle_multiplier
        base_multiplier = self.game_stats.baseIdleMultiplier  # Persistent base multiplier
        combo_state = 1.0  # No combo for idle (always 1.0)
        share_state = 1.0  # Share doesn't affect idle (always 1.0)
        idle_multiplier = self.game_stats.IdleMultiplier  # Current evolution idle multiplier
        follow_multiplier = 2.0 if self.Following else 1.0  # 2x all sprites if following
        
        # Calculate idle sprites: seconds * (base_multiplier * combo_state * share_state * idle_multiplier) * follow_multiplier
        total_idle_multiplier = base_multiplier * combo_state * share_state * idle_multiplier
        idle_sprites = seconds_elapsed * total_idle_multiplier * follow_multiplier
        
        # Update last event time
        self.last_event_time = current_time
        
        return idle_sprites, seconds_elapsed
    
    def update_combo_mode(self, current_time=None):
        """Update combo mode status based on likes in last minute"""
        if current_time is None:
            current_time = datetime.now()
        
        # Clean old entries (older than 1 minute)
        one_minute_ago = current_time - timedelta(minutes=1)
        self.stream_activity.Activity = [
            event for event in self.stream_activity.Activity 
            if event['timestamp'] > one_minute_ago
        ]
        
        # Count likes in last minute
        likes_last_minute = sum(
            1 for event in self.stream_activity.Activity 
            if event['type'] == 'like'
        )
        
        # Update combo mode
        was_combo_mode = self.game_stats.Combo_mode
        self.game_stats.Combo_mode = likes_last_minute >= 100
        
        return self.game_stats.Combo_mode, was_combo_mode
    
    def get_power_level(self):
        """Calculate power level (sprites per second) including idle multiplier"""
        # Get sprites earned in the last minute from activity tracking
        total_sprites_from_events = sum(s['sprites'] for s in self.stream_activity.sprite_history)
        
        # Add idle sprites for the time period (60 seconds) using new multiplier system
        base_multiplier = self.game_stats.baseIdleMultiplier  # Persistent base multiplier
        idle_multiplier = self.game_stats.IdleMultiplier  # Current evolution idle multiplier
        follow_multiplier = 2.0 if self.Following else 1.0
        total_idle_multiplier = base_multiplier * 1.0 * 1.0 * idle_multiplier  # combo_state=1, share_state=1 for idle
        idle_sprites_per_minute = 60 * total_idle_multiplier * follow_multiplier
        
        # Total sprites per minute
        total_sprites_per_minute = total_sprites_from_events + idle_sprites_per_minute
        
        # Convert to sprites per second
        sprites_per_second = total_sprites_per_minute / 60
        
        effective_idle = total_idle_multiplier * follow_multiplier
        return sprites_per_second, total_sprites_from_events, idle_sprites_per_minute, effective_idle
    
    def save_to_database(self, filename):
        """Save current profile state to database"""
        profile_data = {
            "unique_id": self.UniqueID,
            "username": self.UserName,
            "profile_pic": getattr(self, 'profile_pic', ''),
            "total_likes_sent": self.Likes,
            "total_comments": self.TotalComments,
            "following": self.Following,
            "has_followed": self.HasFollowed,
            "diamonds_received": self.game_stats.diamonds,
            "total_shares": self.Shares,
            "last_event_time": self.last_event_time.isoformat() if isinstance(self.last_event_time, datetime) else self.last_event_time,
            
            "game_stats": {
                "sprites_total": self.game_stats.Sprites_Total,
                "upgrade_stones": self.game_stats.UpgradeStones,
                "like_multiplier": self.game_stats.LikeMultiplier,
                "idle_multiplier": self.game_stats.IdleMultiplier,
                "share_multiplier": self.game_stats.ShareMultiplier,
                "base_like_multiplier": self.game_stats.baseLikeMultiplier,
                "base_idle_multiplier": self.game_stats.baseIdleMultiplier,
                "base_share_multiplier": self.game_stats.baseShareMultiplier,
                "base_combo_multiplier": self.game_stats.baseComboMultiplier,
                "base_upgrade_stones_start": self.game_stats.baseUpgradeStonesStart,
                "multi_purchased": self.game_stats.MultiPurchased,
                "idle_purchased": self.game_stats.IdlePurchased,
                "share_purchased": self.game_stats.UpgradesPurchased,
                "evolved": self.game_stats.Evolved,
                "combo_mode": self.game_stats.Combo_mode,
                "evolution_stones_collected": self.game_stats.evolution_stones_collected,
                "evolution_number": self.game_stats.evolution_number,
                "current_evolution_stones": self.game_stats.current_evolution_stones,
                "likes_stones_earned": getattr(self.game_stats, 'likes_stones_earned', 0),
                "comments_stones_earned": getattr(self.game_stats, 'comments_stones_earned', 0),
                "shares_milestone_progress": getattr(self.game_stats, 'shares_milestone_progress', 0),
                "watch_time_milestone_progress": getattr(self.game_stats, 'watch_time_milestone_progress', 0),
                "share_start_time": getattr(self.game_stats, 'share_start_time', None),
                "share_duration_seconds": getattr(self.game_stats, 'share_duration_seconds', 0),
                "share_multiplier_bonus": getattr(self.game_stats, 'share_multiplier_bonus', 0.0),
                "share_active": getattr(self.game_stats, 'share_active', False)
            },
            
            "power_stones": {
                "generic": self.power_stones.Generic,
                "common": self.power_stones.Common,
                "rare": self.power_stones.Rare,
                "epic": self.power_stones.Epic,
                "legendary": self.power_stones.Legendary
            }
        }
        
        return upsert_db(filename, self.UniqueID, profile_data)

# Example usage
if __name__ == "__main__":
    user = UserProfile("StreamFan123", "Loves gaming streams", "USER_001", 0, "STREAM_001")
    
    # Simulate user interactions
    user.add_like()
    user.follow_streamer()
    user.share_stream()
    
    print(user.get_user_summary())