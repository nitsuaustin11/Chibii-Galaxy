# Stream Gaming System - Complete Functionality Guide

## Overview
This is a comprehensive streaming gamification system where viewers can earn sprites, upgrade multipliers, and evolve their profiles through various interactions.

## Core Game Objects

### 1. UserProfile
Main user object containing all player data and methods.

**Basic Properties:**
- `UserName`: Display name
- `UniqueID`: Unique identifier
- `Profile`: User description
- `Likes`: Total likes given
- `Comments`: Comments made this session
- `Shares`: Total shares made
- `TotalComments`: Lifetime comments
- `Following`: Currently following status
- `HasFollowed`: Has ever followed (one-time bonus)

### 2. GameStats
Handles all game progression and currency.

**Properties:**
- `Sprites_Total`: Main currency (sprites)
- `diamonds`: Gifts received count
- `UpgradeStones`: Currency for upgrades
- `LikeMultiplier`: Sprites earned per like
- `IdleMultiplier`: Sprites earned over time
- `ShareMultiplier`: Bonus multiplier from shares
- `baseLikeMultiplier`: Permanent bonus from rebirth
- `baseIdleMultiplier`: Permanent idle bonus from rebirth
- `baseUpgradeStonesStart`: Starting stones after rebirth
- `Evolved`: Number of rebirths completed

### 3. PowerStones
Rare collectible items with upgrade relationships.

**Stone Types & Conversion:**
- `Generic`: 100 sprites = 1 generic stone
- `Common`: 100 generic stones = 1 common stone  
- `Rare`: 100 generic stones = 1 rare stone
- `Epic`: 100 rare stones = 1 epic stone
- `Legendary`: 100 epic stones = 1 legendary stone

### 4. Achievements
Comprehensive achievement tracking system.

## Game Mechanics

### Sprite System
**Sprites** are the main game currency earned through:
- **Likes**: 1 × LikeMultiplier (base amount is always 1)
- **Gifts/Diamonds**: 100 × LikeMultiplier × diamond_count
- **Following Bonus**: +1 to base idle multiplier (permanent)
- **Share Multiplier**: Bonus applied after share period

### Upgrade System

**Key Formula:** `Final Multiplier = 1.0 + Base Multiplier + Upgrade Bonuses`

- **All multipliers start at 1.0**
- **All base multipliers start at 0.0**
- **Base multipliers are permanent bonuses from rebirth/following**
- **Following adds +1.0 to base idle multiplier (permanent)**

#### Like Multiplier Upgrades
**Starting Value:** 1.0x  
**Upgrade Costs:** 1 upgrade stone per level

**Progression Rules:**
- 1st upgrade: 1.0 → 1.5 (+0.5)
- 2nd upgrade: 1.5 → 2.0 (+0.5) 
- 3rd upgrade: 2.0 → 2.4 (+0.4)
- 4th upgrade: 2.4 → 2.7 (+0.3)
- 5th upgrade: 2.7 → 3.0 (+0.3)
- 6th+ upgrade: +0.2 per upgrade (until 100th)
- 101st+ upgrade: +0.1 per upgrade

#### Idle Multiplier Upgrades
**Starting Value:** 1.0x  
**Upgrade Costs:** 1 upgrade stone per level

**Progression Rules:**
- 1st upgrade: 1.0 → 2.0 (+1.0)
- 2nd upgrade: 2.0 → 3.0 (+1.0)
- 3rd-6th upgrades: +0.5 per upgrade
- 7th+ upgrades: Start at +0.4, decrease by 0.1 until minimum +0.2
- 101st+ upgrade: +0.1 per upgrade

#### Share Multiplier Upgrades
**Starting Values:** 10 seconds, 2.0x multiplier  
**Upgrade Costs:** 1 upgrade stone per level

**Progression Rules:**
- 1st upgrade: 15 seconds, 2.5x
- 2nd upgrade: 20 seconds, 3.0x
- 3rd+ upgrades: +1 second, +0.1x multiplier

### Rebirth/Evolution System

**Requirements:**
- Must be following the streamer
- Must have joined Discord
- Must have 10+ shares
- Must have 10+ comments
- Must have 1,000,000+ sprites

**Rebirth Bonus Calculation:**
- For every 1,000,000 sprites: +1 bonus point
- Bonus truncated to 1 decimal (1,434,000 sprites = 1.4 bonus)

**Rebirth Choices:**
1. **Base Like Multiplier**: Permanent addition to like multiplier
2. **Base Idle Multiplier**: Permanent addition to idle multiplier  
3. **Starting Upgrade Stones**: Extra stones at rebirth start

**Rebirth Reset:**
- Sprites_Total → 0
- All upgrade purchases → 0
- UpgradeStones → baseUpgradeStonesStart
- Evolution level +1
- Multipliers recalculated with new base values

## Chat Commands

### User Commands
- `#profile` - Display user stats and ranking
- `#usemulti [amount]` - Spend upgrade stones on like multiplier
- `#useidle [amount]` - Spend upgrade stones on idle multiplier
- `#useshare [amount]` - Spend upgrade stones on share multiplier

### Command Examples
```
#profile
> @StreamFan123 total sprites: 45,670, upgrade stones: 23, multiplier: 3.2, idle multiplier: 4.1, ranking: 145/1234 players, evolution level: 2

#usemulti 5
> Like multiplier upgraded to 3.7x

#useidle 3
> Idle multiplier upgraded to 4.7x

#useshare 2
> Share upgraded: 17s duration, 3.7x multiplier
```

## Achievement System

### Categories & Milestones

**Power Stone Achievements:**
- First/10/50 of each stone type (Generic, Common, Rare, Epic, Legendary)

**Like Achievements:**
- Milestones: 50, 100, 250, 500, 1K, 2.5K, 5K, 7.5K, 10K, 12.5K, 15K, 25K, 50K, 100K

**Comment Achievements:**
- Milestones: 1, 10, 25, 50, 100, 250, 500, 1K, 1.25K, 1.5K, 2.5K, 5K, 10K

**Sprite Achievements:**
- Milestones: 100, 250, 500, 750, 1K, 1.5K, 2K, 2.5K, 5K, 7.5K, 10K, 12.5K, 15K, 20K, 25K, 50K, 100K, 250K, 500K, 1M

**Time Watched Achievements:**
- Milestones: 30sec, 1min, 2min, 5min, 10min, 30min, 1hr, 2hr, 5hr, 10hr

**Upgrade Achievements:**
- Milestones: 1, 5, 10, 20, 30, 50, 100, 250, 500, 1000

**Meta Achievements:**
- Achievement count milestones: 5, 10, 15, 20, 25, 30, 40, 50, 75, 100

## API Methods

### UserProfile Methods

#### Basic Interactions
```python
user.add_like()                          # Add like and earn sprites
user.follow_streamer()                   # Follow (one-time bonus)
user.share_stream()                      # Share stream
user.receive_gift(diamond_count)         # Process gift/diamonds
```

#### Store Operations
```python
user.process_chat_command("#usemulti 5") # Process chat upgrade command
user.get_profile_display()               # Get formatted profile string
user.attempt_rebirth("like", 2.5)        # Attempt rebirth with bonus
user.can_rebirth()                       # Check rebirth eligibility
user.activate_share()                    # Activate share multiplier
user.check_share_status()                # Check share timer
```

#### Information Retrieval
```python
user.get_user_summary()                  # Get comprehensive stats dict
user.achievements.count_unlocked()       # Count total achievements
user.power_stones.get_total()            # Get total power stones
```

### Store System Methods

#### GameStore (Static Calculations)
```python
GameStore.calculate_like_multiplier_value(upgrades, base)
GameStore.calculate_idle_multiplier_value(upgrades, base)
GameStore.calculate_share_duration(upgrades)
GameStore.calculate_share_multiplier_value(upgrades)
GameStore.can_rebirth(user_profile)
GameStore.calculate_rebirth_bonus(sprites_total)
GameStore.process_gift(user_profile, diamond_count)
```

#### UpgradeManager (Upgrade Processing)
```python
UpgradeManager.upgrade_like_multiplier(user, stones)
UpgradeManager.upgrade_idle_multiplier(user, stones)  
UpgradeManager.upgrade_share_multiplier(user, stones)
```

#### RebirthManager (Evolution Processing)
```python
RebirthManager.perform_rebirth(user, choice, bonus_amount)
```

#### ShareManager (Share System)
```python
ShareManager.activate_share(user)
ShareManager.check_share_expired(user)
```

## Usage Examples

### Creating a New User
```python
from user_profile import UserProfile

user = UserProfile("StreamerFan", "Love the content!", "USER_001", 0, "STREAM_001")
```

### Simulating User Activity
```python
# User gives likes and earns sprites
for _ in range(10):
    user.add_like()

# User receives gift
user.receive_gift(5)  # 5 diamonds

# User upgrades multiplier
response = user.process_chat_command("#usemulti 3")
print(response)  # "Like multiplier upgraded to 1.8x"

# Check profile
print(user.get_profile_display())
```

### Rebirth Process
```python
# Check if can rebirth
if user.can_rebirth():
    # Perform rebirth, choosing like multiplier bonus
    success, message = user.attempt_rebirth("like", 1.5)
    if success:
        print(f"Rebirth successful! {message}")
```

## Data Persistence
The system is designed to work with any persistence layer. Key data to save:
- All UserProfile properties
- All nested object states (GameStats, Achievements, PowerStones, StreamActivity)
- Timestamp data for session tracking
- Achievement unlock states

## Performance Considerations
- Achievement checking should be batched
- Share multiplier timing requires periodic checking
- Ranking calculations need global user context
- Large user bases may need caching for profile displays