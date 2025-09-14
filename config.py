import os
from typing import Optional
from pathlib import Path

class GameConfig:
    """
    Centralized configuration management system for the stream game.
    Loads from .env file with sensible defaults for all settings.
    """

    def __init__(self, env_file: str = ".env"):
        self.env_file = env_file
        self._load_environment()
        self._validate_config()

    def _load_environment(self):
        """Load configuration from .env file"""
        env_path = Path(self.env_file)
        if env_path.exists():
            with open(env_path, 'r') as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith('#') and '=' in line:
                        key, value = line.split('=', 1)
                        os.environ[key.strip()] = value.strip()

        # Load all configuration values with defaults
        self._streamer_username = os.getenv('STREAMER_USERNAME', 'default_streamer')
        self._streamer_display_name = os.getenv('STREAMER_DISPLAY_NAME', 'Default Streamer')
        self._database_path = os.getenv('DATABASE_PATH', './data')
        self._database_suffix = os.getenv('DATABASE_FILE_SUFFIX', '_data.json')

        # Game mechanics
        self._base_like_multiplier = float(os.getenv('BASE_LIKE_MULTIPLIER', '1.0'))
        self._base_idle_multiplier = float(os.getenv('BASE_IDLE_MULTIPLIER', '1.0'))
        self._base_share_duration = int(os.getenv('BASE_SHARE_DURATION', '10'))
        self._base_share_multiplier = float(os.getenv('BASE_SHARE_MULTIPLIER', '2.0'))
        self._sprites_per_power_stone = int(os.getenv('SPRITES_PER_POWER_STONE', '100'))
        self._evolution_sprite_requirement = int(os.getenv('EVOLUTION_SPRITE_REQUIREMENT', '1000000'))

        # Milestones
        self._likes_t1 = int(os.getenv('LIKES_PER_UPGRADE_STONE_T1', '100'))
        self._likes_t2 = int(os.getenv('LIKES_PER_UPGRADE_STONE_T2', '200'))
        self._likes_t3 = int(os.getenv('LIKES_PER_UPGRADE_STONE_T3', '300'))
        self._comments_t1 = int(os.getenv('COMMENTS_PER_UPGRADE_STONE_T1', '3'))
        self._comments_t2 = int(os.getenv('COMMENTS_PER_UPGRADE_STONE_T2', '6'))
        self._shares_per_stone = int(os.getenv('SHARES_PER_UPGRADE_STONE', '3'))

        # Combo system
        self._combo_threshold_t1 = int(os.getenv('COMBO_THRESHOLD_T1', '100'))
        self._combo_threshold_t2 = int(os.getenv('COMBO_THRESHOLD_T2', '200'))
        self._combo_threshold_t3 = int(os.getenv('COMBO_THRESHOLD_T3', '300'))
        self._combo_multiplier_t1 = float(os.getenv('COMBO_MULTIPLIER_T1', '2.0'))
        self._combo_multiplier_t2 = float(os.getenv('COMBO_MULTIPLIER_T2', '2.5'))
        self._combo_multiplier_t3 = float(os.getenv('COMBO_MULTIPLIER_T3', '3.0'))

        # Discord
        self._discord_achievements = os.getenv('DISCORD_WEBHOOK_ACHIEVEMENTS', '')
        self._discord_milestones = os.getenv('DISCORD_WEBHOOK_MILESTONES', '')
        self._discord_events = os.getenv('DISCORD_WEBHOOK_EVENTS', '')

        # Development
        self._debug_mode = os.getenv('DEBUG_MODE', 'false').lower() == 'true'
        self._console_output = os.getenv('CONSOLE_OUTPUT', 'true').lower() == 'true'
        self._database_auto_backup = os.getenv('DATABASE_AUTO_BACKUP', 'true').lower() == 'true'
        self._performance_target_ms = int(os.getenv('PERFORMANCE_TARGET_MS', '200'))

    def _validate_config(self):
        """Validate critical configuration values"""
        if not self._streamer_username or self._streamer_username == 'your_tiktok_username':
            raise ValueError("STREAMER_USERNAME must be set in .env file")

        # Ensure database directory exists
        db_path = Path(self._database_path)
        db_path.mkdir(exist_ok=True)

        # Validate numeric ranges
        if self._performance_target_ms < 50 or self._performance_target_ms > 5000:
            raise ValueError("PERFORMANCE_TARGET_MS should be between 50-5000ms")

    # Streamer Properties
    @property
    def streamer_username(self) -> str:
        return self._streamer_username

    @property
    def streamer_display_name(self) -> str:
        return self._streamer_display_name

    @property
    def database_filename(self) -> str:
        return f"{self._streamer_username}{self._database_suffix}"

    @property
    def database_path(self) -> str:
        return self._database_path

    @property
    def full_database_path(self) -> str:
        return str(Path(self._database_path) / self.database_filename)

    # Game Mechanics Properties
    @property
    def base_like_multiplier(self) -> float:
        return self._base_like_multiplier

    @property
    def base_idle_multiplier(self) -> float:
        return self._base_idle_multiplier

    @property
    def base_share_duration(self) -> int:
        return self._base_share_duration

    @property
    def base_share_multiplier(self) -> float:
        return self._base_share_multiplier

    @property
    def sprites_per_power_stone(self) -> int:
        return self._sprites_per_power_stone

    @property
    def evolution_sprite_requirement(self) -> int:
        return self._evolution_sprite_requirement

    # Milestone Properties
    @property
    def likes_milestone_t1(self) -> int:
        return self._likes_t1

    @property
    def likes_milestone_t2(self) -> int:
        return self._likes_t2

    @property
    def likes_milestone_t3(self) -> int:
        return self._likes_t3

    @property
    def comments_milestone_t1(self) -> int:
        return self._comments_t1

    @property
    def comments_milestone_t2(self) -> int:
        return self._comments_t2

    @property
    def shares_per_upgrade_stone(self) -> int:
        return self._shares_per_stone

    # Combo System Properties
    @property
    def combo_threshold_t1(self) -> int:
        return self._combo_threshold_t1

    @property
    def combo_threshold_t2(self) -> int:
        return self._combo_threshold_t2

    @property
    def combo_threshold_t3(self) -> int:
        return self._combo_threshold_t3

    @property
    def combo_multiplier_t1(self) -> float:
        return self._combo_multiplier_t1

    @property
    def combo_multiplier_t2(self) -> float:
        return self._combo_multiplier_t2

    @property
    def combo_multiplier_t3(self) -> float:
        return self._combo_multiplier_t3

    def get_combo_multiplier_for_likes(self, likes_per_minute: int) -> tuple[float, int]:
        """
        Get combo multiplier and tier for given likes per minute
        Returns: (multiplier, tier) where tier is 0-3
        """
        if likes_per_minute >= self._combo_threshold_t3:
            return self._combo_multiplier_t3, 3
        elif likes_per_minute >= self._combo_threshold_t2:
            return self._combo_multiplier_t2, 2
        elif likes_per_minute >= self._combo_threshold_t1:
            return self._combo_multiplier_t1, 1
        else:
            return 1.0, 0

    # Discord Properties
    @property
    def discord_achievements_webhook(self) -> str:
        return self._discord_achievements

    @property
    def discord_milestones_webhook(self) -> str:
        return self._discord_milestones

    @property
    def discord_events_webhook(self) -> str:
        return self._discord_events

    # Development Properties
    @property
    def debug_mode(self) -> bool:
        return self._debug_mode

    @property
    def console_output(self) -> bool:
        return self._console_output

    @property
    def database_auto_backup(self) -> bool:
        return self._database_auto_backup

    @property
    def performance_target_ms(self) -> int:
        return self._performance_target_ms

    def switch_streamer(self, username: str, display_name: Optional[str] = None):
        """Switch to a different streamer configuration"""
        self._streamer_username = username
        if display_name:
            self._streamer_display_name = display_name

        # Ensure new database directory exists
        self._validate_config()

    def reload_config(self):
        """Reload configuration from .env file"""
        self._load_environment()
        self._validate_config()

# Global configuration instance
config = GameConfig()