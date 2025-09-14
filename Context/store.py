from datetime import datetime, timedelta
import math

class GameStore:
    """
    Handles all upgrade calculations and store operations for the streaming game.
    Manages sprite multipliers, idle multipliers, share multipliers, and rebirth system.
    """
    
    @staticmethod
    def calculate_like_multiplier_cost(current_upgrades):
        """Calculate cost for next like multiplier upgrade"""
        return 1  # Each upgrade costs 1 upgrade stone
    
    @staticmethod
    def calculate_like_multiplier_value(current_upgrades, base_multiplier=0):
        """
        Calculate like multiplier based on current upgrades and base multiplier.
        Rules:
        - Starts at 1.0
        - First upgrade: 1.5 (+0.5)
        - Second upgrade: 2.0 (+0.5)
        - Third upgrade: 2.4 (+0.4)
        - Fourth upgrade: 2.7 (+0.3)
        - Fifth upgrade: 3.0 (+0.3)
        - Sixth upgrade: 3.2 (+0.2)
        - After 5th: +0.2 per upgrade
        - After 100th: +0.1 per upgrade
        """
        multiplier = 1.0 + base_multiplier
        
        if current_upgrades >= 1:
            multiplier += 0.5  # First upgrade
        if current_upgrades >= 2:
            multiplier += 0.5  # Second upgrade
        if current_upgrades >= 3:
            multiplier += 0.4  # Third upgrade
        if current_upgrades >= 4:
            multiplier += 0.3  # Fourth upgrade
        if current_upgrades >= 5:
            multiplier += 0.3  # Fifth upgrade
        
        # Upgrades 6-100: +0.2 each
        if current_upgrades > 5:
            upgrades_6_to_100 = min(current_upgrades - 5, 95)
            multiplier += upgrades_6_to_100 * 0.2
        
        # Upgrades 101+: +0.1 each
        if current_upgrades > 100:
            upgrades_after_100 = current_upgrades - 100
            multiplier += upgrades_after_100 * 0.1
        
        return round(multiplier, 1)
    
    @staticmethod
    def calculate_idle_multiplier_cost(current_upgrades):
        """Calculate cost for next idle multiplier upgrade"""
        return 1  # Each upgrade costs 1 upgrade stone
    
    @staticmethod
    def calculate_idle_multiplier_value(current_upgrades, base_idle=0):
        """
        Calculate idle multiplier based on current upgrades and base idle.
        Rules:
        - Starts at 0.0 (no idle sprites until first upgrade)
        - First upgrade: 0 -> 1.0
        - Second upgrade: 1.0 -> 2.0
        - Third-sixth upgrades: +0.5 each (2->2.5->3->3.5->4)
        - After 6th: Start at +0.4, decrease by 0.1 until +0.2 minimum
        - After 100th: +0.1 per upgrade
        """
        multiplier = 0.0 + base_idle  # Start at 0, no idle until first upgrade
        
        if current_upgrades >= 1:
            multiplier += 1.0  # First upgrade
        if current_upgrades >= 2:
            multiplier += 1.0  # Second upgrade
        
        # Upgrades 3-6: +0.5 each
        if current_upgrades > 2:
            upgrades_3_to_6 = min(current_upgrades - 2, 4)
            multiplier += upgrades_3_to_6 * 0.5
        
        # Upgrades 7+: Start at +0.4, decrease by 0.1 until +0.2
        if current_upgrades > 6:
            remaining_upgrades = current_upgrades - 6
            # Calculate decreasing bonuses until we hit 0.2 minimum
            bonus_per_upgrade = max(0.4 - (remaining_upgrades - 1) * 0.1, 0.2)
            
            if current_upgrades <= 100:
                for i in range(remaining_upgrades):
                    current_bonus = max(0.4 - i * 0.1, 0.2)
                    multiplier += current_bonus
            else:
                # Calculate up to 100, then add 0.1 for each after
                upgrades_to_100 = 100 - 6
                for i in range(upgrades_to_100):
                    current_bonus = max(0.4 - i * 0.1, 0.2)
                    multiplier += current_bonus
                
                # Upgrades after 100: +0.1 each
                upgrades_after_100 = current_upgrades - 100
                multiplier += upgrades_after_100 * 0.1
        
        return round(multiplier, 1)
    
    @staticmethod
    def calculate_share_multiplier_cost(current_upgrades):
        """Calculate cost for next share multiplier upgrade"""
        return 1  # Each upgrade costs 1 upgrade stone
    
    @staticmethod
    def calculate_share_duration(current_upgrades):
        """
        Calculate share duration based on upgrades.
        Rules:
        - Starts at 10 seconds
        - First upgrade: 15 seconds
        - Second upgrade: 20 seconds
        - Third upgrade+: +1 second per upgrade
        """
        if current_upgrades == 0:
            return 10
        elif current_upgrades == 1:
            return 15
        elif current_upgrades == 2:
            return 20
        else:
            return 20 + (current_upgrades - 2)
    
    @staticmethod
    def calculate_share_multiplier_value(current_upgrades):
        """
        Calculate share multiplier based on upgrades.
        Rules:
        - Starts at 2.0 (base share multiplier)
        - First upgrade: 2.5
        - Second upgrade: 3.0
        - Third upgrade+: +0.1 per upgrade
        """
        if current_upgrades == 0:
            return 2.0  # Base share multiplier starts at 2.0x
        elif current_upgrades == 1:
            return 2.5
        elif current_upgrades == 2:
            return 3.0
        else:
            return 3.0 + (current_upgrades - 2) * 0.1
    
    @staticmethod
    def can_rebirth(user_profile):
        """
        Check if user meets rebirth requirements:
        - Must be following
        - Must have joined discord (we'll assume this is tracked)
        - Must have 10+ shares
        - Must have 10+ comments  
        - Must have 1,000,000+ sprites
        """
        return (user_profile.Following and 
                user_profile.Shares >= 10 and
                user_profile.TotalComments >= 10 and
                user_profile.game_stats.Sprites_Total >= 1000000)
    
    @staticmethod
    def calculate_evolution_stones(sprites_total):
        """
        Calculate evolution stones available based on sprite total.
        1 evolution stone per 1 million sprites (with decimal precision)
        Example: 1.5M sprites = 1.5 evolution stones
        """
        million_sprites = sprites_total / 1000000
        return round(million_sprites, 1)  # Round to 1 decimal place
    
    @staticmethod
    def process_gift(user_profile, diamond_count):
        """
        Process gift/diamond from user.
        Rules:
        - 1 diamond = +100 * total_multiplier * diamond_count sprites (no combo/share bonus)
        - 1 diamond = +1 upgrade stone
        """
        # Calculate total multiplier without combo/share bonuses (base * like only)
        base_multiplier = user_profile.game_stats.baseLikeMultiplier
        like_multiplier = user_profile.game_stats.LikeMultiplier
        total_multiplier = base_multiplier * like_multiplier
        sprites_earned = 100 * total_multiplier * diamond_count
        stone_message = user_profile.game_stats.add_sprites(sprites_earned, user_profile.power_stones)
        user_profile.game_stats.diamonds += diamond_count
        user_profile.LifetimeGifts += diamond_count  # Track lifetime total
        user_profile.game_stats.UpgradeStones += diamond_count
        
        # Return both sprite count and stone message
        result = f"Received {diamond_count} diamonds! Earned {sprites_earned:,} sprites and {diamond_count} upgrade stones!"
        if stone_message:
            result += f" Power stones: {stone_message}"
        return result

class UpgradeManager:
    """Handles all upgrade operations and validations"""
    
    @staticmethod
    def upgrade_like_multiplier(user_profile, stones_to_use):
        """Upgrade like multiplier using upgrade stones"""
        if user_profile.game_stats.UpgradeStones < stones_to_use:
            return False, "Not enough upgrade stones"
        
        # Apply upgrades
        user_profile.game_stats.UpgradeStones -= stones_to_use
        user_profile.game_stats.MultiPurchased += stones_to_use
        
        # Recalculate multiplier
        new_multiplier = GameStore.calculate_like_multiplier_value(
            user_profile.game_stats.MultiPurchased, 
            user_profile.game_stats.baseLikeMultiplier
        )
        user_profile.game_stats.LikeMultiplier = new_multiplier
        
        return True, f"Like multiplier upgraded to {new_multiplier}x"
    
    @staticmethod
    def upgrade_idle_multiplier(user_profile, stones_to_use):
        """Upgrade idle multiplier using upgrade stones"""
        if user_profile.game_stats.UpgradeStones < stones_to_use:
            return False, "Not enough upgrade stones"
        
        # Apply upgrades
        user_profile.game_stats.UpgradeStones -= stones_to_use
        user_profile.game_stats.IdlePurchased += stones_to_use
        
        # Recalculate multiplier
        new_multiplier = GameStore.calculate_idle_multiplier_value(
            user_profile.game_stats.IdlePurchased,
            user_profile.game_stats.baseIdleMultiplier
        )
        user_profile.game_stats.IdleMultiplier = new_multiplier
        
        return True, f"Idle multiplier upgraded to {new_multiplier}x"
    
    @staticmethod
    def upgrade_share_multiplier(user_profile, stones_to_use):
        """Upgrade share multiplier using upgrade stones"""
        if user_profile.game_stats.UpgradeStones < stones_to_use:
            return False, "Not enough upgrade stones"
        
        # Apply upgrades
        user_profile.game_stats.UpgradeStones -= stones_to_use
        user_profile.game_stats.UpgradesPurchased += stones_to_use
        
        # Recalculate share values
        new_duration = GameStore.calculate_share_duration(user_profile.game_stats.UpgradesPurchased)
        new_multiplier = GameStore.calculate_share_multiplier_value(user_profile.game_stats.UpgradesPurchased)
        user_profile.game_stats.ShareMultiplier = new_multiplier
        
        return True, f"Share upgraded: {new_duration}s duration, {new_multiplier}x multiplier"

class RebirthManager:
    """Handles rebirth/evolution operations"""
    
    @staticmethod
    def perform_rebirth(user_profile, choice):
        """
        Perform rebirth/evolution with stat reset and permanent base bonus.
        Automatically uses ALL available evolution stones on chosen upgrade.
        Choices: 'like', 'idle', 'share'
        Evolution stones: 1 per million sprites (with decimals)
        """
        if not GameStore.can_rebirth(user_profile):
            return False, "Evolution requirements not met (need 1M+ sprites)"
        
        # Calculate ALL available evolution stones (uses all sprites)
        evolution_stones_available = GameStore.calculate_evolution_stones(user_profile.game_stats.Sprites_Total)
        
        if evolution_stones_available <= 0:
            return False, "No evolution stones available"
        
        # Store power stones, following status, achievements, and lifetime stats (these persist through evolution)
        preserved_power_stones = {
            'generic': user_profile.power_stones.Generic,
            'common': user_profile.power_stones.Common,
            'rare': user_profile.power_stones.Rare,
            'epic': user_profile.power_stones.Epic,
            'legendary': user_profile.power_stones.Legendary
        }
        
        # Preserve following status
        preserved_following = user_profile.Following
        preserved_has_followed = user_profile.HasFollowed
        
        # Preserve achievements (CRITICAL: achievements must persist across evolutions)
        preserved_achievements = user_profile.achievements
        
        # Preserve lifetime stats (persistent across all evolutions)
        preserved_lifetime_likes = user_profile.LifetimeLikes
        preserved_lifetime_comments = user_profile.LifetimeComments
        preserved_lifetime_shares = user_profile.LifetimeShares
        preserved_lifetime_total_comments = user_profile.LifetimeTotalComments
        preserved_lifetime_gifts = user_profile.LifetimeGifts
        
        # Preserve power stone display tracking (persistent across evolutions)
        preserved_power_stone_display_tier = user_profile.game_stats.power_stone_display_tier
        preserved_power_stone_last_displayed = user_profile.game_stats.power_stone_last_displayed.copy()
        
        # Track evolution data (persistent, never reset)
        current_sprites = user_profile.game_stats.Sprites_Total
        user_profile.game_stats.current_evolution_stones = evolution_stones_available
        user_profile.game_stats.evolution_number += 1  # Increment evolution number
        user_profile.game_stats.evolution_stones_collected += evolution_stones_available  # Add to total collected
        
        # Calculate achievement stones BEFORE reset (these go to baseUpgradeStonesStart so they persist)
        achievement_stones = 0
        evolution_num = user_profile.game_stats.evolution_number
        
        # Evolution count achievements (based on persistent evolution_number)
        if evolution_num == 1:
            achievement_stones += 1  # First evolution
        elif evolution_num == 2:
            achievement_stones += 1  # Second evolution
        elif evolution_num == 5:
            achievement_stones += 1  # Fifth evolution
        elif evolution_num == 7:
            achievement_stones += 1  # Seventh evolution
        elif evolution_num == 10:
            achievement_stones += 1  # Tenth evolution
        
        # High-value evolution achievements (based on sprites at evolution time)
        if current_sprites >= 100000000:
            achievement_stones += 1  # 100M sprites
        elif current_sprites >= 75000000:
            achievement_stones += 1  # 75M sprites
        elif current_sprites >= 50000000:
            achievement_stones += 1  # 50M sprites
        elif current_sprites >= 25000000:
            achievement_stones += 1  # 25M sprites
        elif current_sprites >= 15000000:
            achievement_stones += 1  # 15M sprites
        elif current_sprites >= 10000000:
            achievement_stones += 1  # 10M sprites
        elif current_sprites >= 5000000:
            achievement_stones += 1  # 5M sprites
        elif current_sprites >= 3000000:
            achievement_stones += 1  # 3M sprites
        elif current_sprites >= 2000000:
            achievement_stones += 1  # 2M sprites
        
        # Add achievement stones to base upgrade stones (so they persist through reset)
        user_profile.game_stats.baseUpgradeStonesStart += achievement_stones
        
        # Apply ALL evolution stones to chosen base multiplier (which are persistent through evolution)
        if choice.lower() == 'like':
            user_profile.game_stats.baseLikeMultiplier += evolution_stones_available
        elif choice.lower() == 'idle':
            user_profile.game_stats.baseIdleMultiplier += evolution_stones_available
        elif choice.lower() == 'share':
            # For share: each evolution stone = 1.25x multiplier to share system
            user_profile.game_stats.baseShareMultiplier *= (1.25 ** evolution_stones_available)
        elif choice.lower() == 'combo':
            user_profile.game_stats.baseComboMultiplier += evolution_stones_available * 0.5  # Each stone = +0.5 per stage
        elif choice.lower() == 'stones':
            user_profile.game_stats.baseUpgradeStonesStart += evolution_stones_available * 100  # Each stone = +100 upgrade stones
        else:
            return False, "Invalid choice. Use 'like', 'idle', 'share', 'combo', or 'stones'"
        
        # COMPLETE RESET - Everything gets wiped except power stones and base upgrade stones
        user_profile.game_stats.Sprites_Total = 0
        user_profile.game_stats.UpgradeStones = user_profile.game_stats.baseUpgradeStonesStart  # Start with base stones
        user_profile.game_stats.diamonds = 0
        user_profile.game_stats.MultiPurchased = 0
        user_profile.game_stats.IdlePurchased = 0
        user_profile.game_stats.UpgradesPurchased = 0
        user_profile.game_stats.Evolved = user_profile.game_stats.evolution_number  # Update legacy field for compatibility
        
        # Reset milestone tracking
        user_profile.game_stats.likes_stones_earned = 0
        user_profile.game_stats.comments_stones_earned = 0
        user_profile.game_stats.shares_milestone_progress = 0
        user_profile.game_stats.watch_time_milestone_progress = 0
        
        # Reset combo tracking
        user_profile.game_stats.Combo_mode = False
        user_profile.game_stats.combo_tier_reached = 0
        user_profile.game_stats.combo_start_time = None
        user_profile.game_stats.combo_duration_stone_awarded = False
        
        # Reset current evolution user stats (but preserve following status and lifetime stats)
        user_profile.Likes = 0
        user_profile.TotalComments = 0
        user_profile.Shares = 0
        # Following status and achievements are preserved and restored later
        # Lifetime stats are preserved and restored later
        
        # Restore power stones and following status (persistent across evolution)
        user_profile.power_stones.Generic = preserved_power_stones['generic']
        user_profile.power_stones.Common = preserved_power_stones['common']
        user_profile.power_stones.Rare = preserved_power_stones['rare']
        user_profile.power_stones.Epic = preserved_power_stones['epic']
        user_profile.power_stones.Legendary = preserved_power_stones['legendary']
        
        # Restore following status
        user_profile.Following = preserved_following
        user_profile.HasFollowed = preserved_has_followed
        
        # Restore achievements (CRITICAL: achievements persist across evolutions)
        user_profile.achievements = preserved_achievements
        
        # Restore lifetime stats (persistent across all evolutions)
        user_profile.LifetimeLikes = preserved_lifetime_likes
        user_profile.LifetimeComments = preserved_lifetime_comments
        user_profile.LifetimeShares = preserved_lifetime_shares
        user_profile.LifetimeTotalComments = preserved_lifetime_total_comments
        user_profile.LifetimeGifts = preserved_lifetime_gifts
        
        # Restore power stone display tracking (persistent across evolutions)
        user_profile.game_stats.power_stone_display_tier = preserved_power_stone_display_tier
        user_profile.game_stats.power_stone_last_displayed = preserved_power_stone_last_displayed
        
        # Reset current evolution multipliers to their starting values
        # Base multipliers are persistent and used in calculations, current multipliers reset
        user_profile.game_stats.LikeMultiplier = 1.0  # Current evolution like multiplier resets to 1.0
        user_profile.game_stats.IdleMultiplier = 0.0  # Current evolution idle multiplier resets to 0.0 (needs upgrade)
        user_profile.game_stats.ShareMultiplier = 1.0  # Current evolution share multiplier resets to 1.0
        
        # Create result message including achievement stones
        achievement_message = f" | Achievement stones: +{achievement_stones}" if achievement_stones > 0 else ""
        return True, f"EVOLUTION COMPLETE! {choice.title()} base +{evolution_stones_available}{achievement_message} | Evolution #{evolution_num} | All stats reset | Power stones preserved"

class ShareManager:
    """Handles share multiplier timing and effects"""
    
    @staticmethod
    def activate_share(user_profile):
        """Activate share multiplier effect"""
        if user_profile.stream_activity.shared_State:
            return False, "Share already active"
        
        current_time = datetime.now()
        duration = GameStore.calculate_share_duration(user_profile.game_stats.UpgradesPurchased)
        share_multiplier = GameStore.calculate_share_multiplier_value(user_profile.game_stats.UpgradesPurchased)
        
        # Activate share state
        user_profile.stream_activity.shared_State = True
        user_profile.stream_activity.ShareTime = current_time.timestamp() + duration
        
        # Set temporary multiplier
        user_profile.game_stats.temp_multiplier = share_multiplier - 1.0  # Additional multiplier
        user_profile.game_stats.temp_multiplier_end_time = current_time.timestamp() + duration
        
        return True, f"Share activated: +{share_multiplier:.1f}x multiplier for {duration} seconds"
    
    @staticmethod
    def check_share_expired(user_profile):
        """Check if share multiplier has expired and clear temporary multiplier"""
        if not user_profile.stream_activity.shared_State:
            return False, 0
        
        current_time = datetime.now().timestamp()
        if current_time >= user_profile.stream_activity.ShareTime:
            # Share expired, clear temporary multiplier
            multiplier = GameStore.calculate_share_multiplier_value(user_profile.game_stats.UpgradesPurchased)
            user_profile.stream_activity.shared_State = False
            
            # Clear temporary multiplier if it exists
            if hasattr(user_profile.game_stats, 'temp_multiplier'):
                user_profile.game_stats.temp_multiplier = 0.0
            if hasattr(user_profile.game_stats, 'temp_multiplier_end_time'):
                user_profile.game_stats.temp_multiplier_end_time = None
            
            return True, multiplier
        
        return False, 0
    
    # Old multiplier method removed - now using user_profile.get_total_like_multiplier() instead