import asyncio
from datetime import datetime
from typing import Dict, Any
from dataclasses import dataclass

# Import our classified system
from config import config
from event_queue import LikeEventData
from unified_event_handler import event_handler
from display_data import display_data

@dataclass
class MockTikTokUser:
    """Mock TikTok user for testing"""
    unique_id: str
    nickname: str
    avatar_thumb: Any = None
    follow_info: Any = None

@dataclass
class MockFollowInfo:
    """Mock follow info"""
    follow_status: int = 0  # 0 = not following, 1 = following

@dataclass
class MockAvatarThumb:
    """Mock avatar thumbnail"""
    m_urls: list

@dataclass
class MockLikeEvent:
    """Mock TikTok Like Event for testing"""
    user: MockTikTokUser
    count: int
    total: int = 0

class LikeSystemTester:
    """Test the Like Event processing system"""

    def __init__(self):
        self.test_results = []

    async def run_all_tests(self):
        """Run comprehensive test suite"""
        print("Starting Like Event System Tests...")
        print("=" * 50)

        # Start the event handler background processing
        event_handler.start_processing()

        try:
            # Test basic like processing
            await self.test_basic_like_processing()

            # Test combo mode activation
            await self.test_combo_mode_activation()

            # Test milestone progression
            await self.test_milestone_progression()

            # Test achievements
            await self.test_achievements()

            # Test performance with multiple users
            await self.test_performance_multiple_users()

            # Test system status
            await self.test_system_status()

        finally:
            # Stop background processing
            await event_handler.stop_processing()

        # Print test results
        self.print_test_summary()

    async def test_basic_like_processing(self):
        """Test basic like event processing"""
        print("\nTest: Basic Like Processing")

        # Create mock like event
        user = MockTikTokUser(
            unique_id="test_user_001",
            nickname="TestUser001",
            avatar_thumb=MockAvatarThumb(m_urls=["https://example.com/avatar1.jpg"]),
            follow_info=MockFollowInfo(follow_status=0)
        )

        event = MockLikeEvent(user=user, count=5)

        # Process the event
        success = await event_handler.handle_like_event(event)

        # Force process queue to see immediate results
        processed_count = await event_handler.force_process_queue()

        # Check results
        web_data = display_data.get_web_dashboard_data()
        user_stats = web_data['immediate']['user_stats'].get('test_user_001')

        if success and user_stats and user_stats['sprites_gained'] > 0:
            print(f"PASS: User gained {user_stats['sprites_gained']} sprites from 5 likes")
            print(f"   Total sprites: {user_stats['total_sprites']}")
            print(f"   Multiplier: {user_stats['multiplier']}x")
            self.test_results.append(("Basic Like Processing", True))
        else:
            print("FAIL: Like event processing failed")
            self.test_results.append(("Basic Like Processing", False))

    async def test_combo_mode_activation(self):
        """Test combo mode activation at 100 likes/minute"""
        print("\nTest: Combo Mode Activation")

        user = MockTikTokUser(
            unique_id="test_user_002",
            nickname="ComboUser",
            follow_info=MockFollowInfo(follow_status=0)
        )

        # Send 20 events of 5 likes each = 100 likes to trigger combo
        for i in range(20):
            event = MockLikeEvent(user=user, count=5)
            await event_handler.handle_like_event(event)

        # Process all events
        processed_count = await event_handler.force_process_queue()

        # Check if combo mode was activated
        web_data = display_data.get_web_dashboard_data()
        user_stats = web_data['immediate']['user_stats'].get('test_user_002')
        notifications = web_data['delayed']['notifications']

        combo_active = user_stats and user_stats['combo_active']
        combo_notification = any(notif['type'] == 'combo_start' for notif in notifications)

        if combo_active:
            print(f"✅ PASS: Combo mode activated for user with tier {user_stats['combo_tier']}")
            print(f"   Combo multiplier: {user_stats['multiplier']}x")
            self.test_results.append(("Combo Mode Activation", True))
        else:
            print("❌ FAIL: Combo mode not activated")
            self.test_results.append(("Combo Mode Activation", False))

    async def test_milestone_progression(self):
        """Test like milestone system"""
        print("\n🔵 Test: Milestone Progression")

        user = MockTikTokUser(
            unique_id="test_user_003",
            nickname="MilestoneUser",
            follow_info=MockFollowInfo(follow_status=0)
        )

        # Send exactly 100 likes to trigger first milestone
        for i in range(20):  # 20 events × 5 likes = 100 likes
            event = MockLikeEvent(user=user, count=5)
            await event_handler.handle_like_event(event)

        processed_count = await event_handler.force_process_queue()

        # Check for milestone notification
        web_data = display_data.get_web_dashboard_data()
        notifications = web_data['delayed']['notifications']
        console_messages = display_data.get_console_data()

        milestone_notification = any('milestone' in notif['type'] for notif in notifications)
        milestone_console = any('MILESTONE' in msg for msg in console_messages)

        if milestone_notification or milestone_console:
            print("✅ PASS: Milestone triggered at 100 likes")
            print(f"   Notifications: {len(notifications)}")
            self.test_results.append(("Milestone Progression", True))
        else:
            print("❌ FAIL: No milestone triggered at 100 likes")
            self.test_results.append(("Milestone Progression", False))

    async def test_achievements(self):
        """Test achievement system"""
        print("\n🔵 Test: Achievement System")

        user = MockTikTokUser(
            unique_id="test_user_004",
            nickname="AchievementUser",
            follow_info=MockFollowInfo(follow_status=1)  # Following user
        )

        # Send first like event
        event = MockLikeEvent(user=user, count=1)
        await event_handler.handle_like_event(event)
        processed_count = await event_handler.force_process_queue()

        # Check for achievements
        notifications = display_data.get_delayed_notifications()
        achievement_notifications = [n for n in notifications if n.type.value == 'achievement']

        if achievement_notifications:
            print(f"✅ PASS: {len(achievement_notifications)} achievements unlocked")
            for achievement in achievement_notifications:
                print(f"   - {achievement.message}")
            self.test_results.append(("Achievement System", True))
        else:
            print("❌ FAIL: No achievements unlocked")
            self.test_results.append(("Achievement System", False))

    async def test_performance_multiple_users(self):
        """Test system performance with multiple concurrent users"""
        print("\n🔵 Test: Multi-User Performance")

        start_time = asyncio.get_event_loop().time()

        # Create 50 users sending 2 likes each = 100 events
        tasks = []
        for user_num in range(50):
            user = MockTikTokUser(
                unique_id=f"perf_user_{user_num:03d}",
                nickname=f"PerfUser{user_num:03d}",
                follow_info=MockFollowInfo(follow_status=user_num % 2)  # Half following
            )

            for like_count in [3, 7]:  # 2 events per user
                event = MockLikeEvent(user=user, count=like_count)
                tasks.append(event_handler.handle_like_event(event))

        # Process all events concurrently
        results = await asyncio.gather(*tasks)

        # Force process the queue
        processed_count = await event_handler.force_process_queue()

        end_time = asyncio.get_event_loop().time()
        total_time_ms = (end_time - start_time) * 1000

        success_count = sum(1 for r in results if r)

        print(f"   Processed {success_count}/{len(results)} events in {total_time_ms:.1f}ms")
        print(f"   Average time per event: {total_time_ms/len(results):.1f}ms")
        print(f"   Target: <{config.performance_target_ms}ms total")

        if success_count == len(results) and total_time_ms < config.performance_target_ms * 2:
            print("✅ PASS: Multi-user performance acceptable")
            self.test_results.append(("Multi-User Performance", True))
        else:
            print("❌ FAIL: Performance issues or processing errors")
            self.test_results.append(("Multi-User Performance", False))

    async def test_system_status(self):
        """Test system status reporting"""
        print("\n🔵 Test: System Status")

        status = event_handler.get_system_status()

        expected_keys = ['event_queue', 'like_processor', 'display_data', 'performance_metrics']
        has_all_keys = all(key in status for key in expected_keys)

        if has_all_keys:
            print("✅ PASS: System status contains all expected data")
            print(f"   Active users: {status['like_processor']['active_user_profiles']}")
            print(f"   Events processed: {status['performance_metrics']['total_events_processed']}")
            print(f"   Average processing time: {status['performance_metrics']['average_processing_time_ms']:.1f}ms")
            self.test_results.append(("System Status", True))
        else:
            print("❌ FAIL: System status missing expected data")
            self.test_results.append(("System Status", False))

    def print_test_summary(self):
        """Print final test results"""
        print("\n" + "=" * 50)
        print("🧪 TEST RESULTS SUMMARY")
        print("=" * 50)

        passed = sum(1 for _, result in self.test_results if result)
        total = len(self.test_results)

        for test_name, result in self.test_results:
            status = "✅ PASS" if result else "❌ FAIL"
            print(f"{status}: {test_name}")

        print("-" * 50)
        print(f"TOTAL: {passed}/{total} tests passed ({passed/total*100:.1f}%)")

        if passed == total:
            print("🎉 ALL TESTS PASSED! Like Event system is working correctly.")
        else:
            print(f"⚠️  {total-passed} tests failed. Please review the issues above.")

async def main():
    """Run the test suite"""
    # Create .env file if it doesn't exist
    import os
    if not os.path.exists('.env'):
        with open('.env', 'w') as f:
            f.write("STREAMER_USERNAME=test_streamer\n")
            f.write("DEBUG_MODE=true\n")
        print("Created .env file for testing")

    tester = LikeSystemTester()
    await tester.run_all_tests()

if __name__ == "__main__":
    asyncio.run(main())