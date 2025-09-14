import asyncio
import sys
import os
from datetime import datetime
from dataclasses import dataclass

# Add current directory to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# Import our system
try:
    from config import config
    from event_queue import LikeEventData
    from unified_event_handler import event_handler
    from display_data import display_data
    print("Successfully imported all modules")
except ImportError as e:
    print(f"Import error: {e}")
    sys.exit(1)

@dataclass
class MockTikTokUser:
    unique_id: str
    nickname: str
    avatar_thumb: any = None
    follow_info: any = None

@dataclass
class MockFollowInfo:
    follow_status: int = 0

@dataclass
class MockAvatarThumb:
    m_urls: list

@dataclass
class MockLikeEvent:
    user: MockTikTokUser
    count: int
    total: int = 0

async def test_basic_functionality():
    """Test basic Like Event processing"""
    print("\n=== Testing Basic Like Event Processing ===")

    # Start event handler
    event_handler.start_processing()

    try:
        # Create a test user
        user = MockTikTokUser(
            unique_id="test001",
            nickname="TestUser",
            avatar_thumb=MockAvatarThumb(m_urls=["test.jpg"]),
            follow_info=MockFollowInfo(follow_status=0)
        )

        # Create a like event
        event = MockLikeEvent(user=user, count=5)

        print("1. Sending like event...")
        success = await event_handler.handle_like_event(event)
        print(f"   Event queued: {success}")

        # Wait a moment for processing
        await asyncio.sleep(0.1)

        # Force process the queue
        print("2. Processing queued events...")
        processed = await event_handler.force_process_queue()
        print(f"   Events processed: {processed}")

        # Check results
        print("3. Checking results...")
        web_data = display_data.get_web_dashboard_data()

        if 'immediate' in web_data and 'user_stats' in web_data['immediate']:
            user_stats = web_data['immediate']['user_stats']
            if 'test001' in user_stats:
                stats = user_stats['test001']
                print(f"   User found: {stats['username']}")
                print(f"   Sprites gained: {stats['sprites_gained']}")
                print(f"   Total sprites: {stats['total_sprites']}")
                print(f"   Multiplier: {stats['multiplier']}x")

                if stats['sprites_gained'] > 0:
                    print("   SUCCESS: Like event processed correctly!")
                    return True
                else:
                    print("   FAIL: No sprites gained")
                    return False
            else:
                print("   FAIL: User not found in stats")
                return False
        else:
            print("   FAIL: No user stats found")
            return False

    except Exception as e:
        print(f"   ERROR: {e}")
        return False

    finally:
        await event_handler.stop_processing()

async def test_combo_mode():
    """Test combo mode activation"""
    print("\n=== Testing Combo Mode ===")

    event_handler.start_processing()

    try:
        user = MockTikTokUser(
            unique_id="combo001",
            nickname="ComboUser",
            follow_info=MockFollowInfo(follow_status=0)
        )

        # Send many likes quickly to trigger combo
        print("1. Sending 100 likes (20 events x 5 likes each)...")
        for i in range(20):
            event = MockLikeEvent(user=user, count=5)
            await event_handler.handle_like_event(event)

        # Process events
        processed = await event_handler.force_process_queue()
        print(f"   Events processed: {processed}")

        # Check combo status
        web_data = display_data.get_web_dashboard_data()
        if 'combo001' in web_data['immediate']['user_stats']:
            stats = web_data['immediate']['user_stats']['combo001']
            print(f"   Combo active: {stats['combo_active']}")
            print(f"   Combo tier: {stats['combo_tier']}")
            print(f"   Total multiplier: {stats['multiplier']}x")

            if stats['combo_active']:
                print("   SUCCESS: Combo mode activated!")
                return True
            else:
                print("   FAIL: Combo mode not activated")
                return False
        else:
            print("   FAIL: User not found")
            return False

    except Exception as e:
        print(f"   ERROR: {e}")
        return False

    finally:
        await event_handler.stop_processing()

async def test_system_status():
    """Test system status reporting"""
    print("\n=== Testing System Status ===")

    try:
        status = event_handler.get_system_status()

        print("System Status:")
        print(f"   Total events processed: {status.get('performance_metrics', {}).get('total_events_processed', 0)}")
        print(f"   Active user profiles: {status.get('like_processor', {}).get('active_user_profiles', 0)}")
        print(f"   Background task active: {status.get('background_task_active', False)}")

        return True

    except Exception as e:
        print(f"   ERROR: {e}")
        return False

async def main():
    """Run simple tests"""
    print("Starting Like Event System Tests")
    print("=" * 50)

    results = []

    # Test basic functionality
    result1 = await test_basic_functionality()
    results.append(("Basic Processing", result1))

    # Test combo mode
    result2 = await test_combo_mode()
    results.append(("Combo Mode", result2))

    # Test system status
    result3 = await test_system_status()
    results.append(("System Status", result3))

    # Print summary
    print("\n" + "=" * 50)
    print("TEST RESULTS:")
    print("=" * 50)

    passed = 0
    for test_name, success in results:
        status = "PASS" if success else "FAIL"
        print(f"{status}: {test_name}")
        if success:
            passed += 1

    print(f"\nTotal: {passed}/{len(results)} tests passed")

    if passed == len(results):
        print("All tests passed! System is working correctly.")
    else:
        print("Some tests failed. Please check the output above.")

if __name__ == "__main__":
    asyncio.run(main())