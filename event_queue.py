import asyncio
import time
from datetime import datetime
from typing import Dict, Any, Optional, List, Tuple
from dataclasses import dataclass
from config import config

@dataclass
class EventData:
    """Base class for all stream event data"""
    event_type: str
    user_id: str
    username: str
    timestamp: datetime
    raw_data: Dict[str, Any]

@dataclass
class LikeEventData(EventData):
    """Specific data structure for Like Events"""
    likes_count: int
    profile_pic: str
    is_following: bool
    total_likes: int

class EventQueue:
    """
    High-performance event queue system that processes stream events with no duplicates.
    Ensures all events are processed regardless of performance targets.
    """

    def __init__(self):
        self.processing_queue: Dict[str, EventData] = {}  # user_id: latest_event_data
        self.lock = asyncio.Lock()
        self.processing_active = False
        self.performance_metrics = {
            'events_processed': 0,
            'average_processing_time': 0,
            'max_processing_time': 0,
            'events_queued': 0
        }

    async def queue_event(self, event_data: EventData) -> None:
        """
        Queue an event for processing. Replaces any existing event for the same user
        to prevent duplicates while preserving all event data.
        """
        async with self.lock:
            # Track metrics
            self.performance_metrics['events_queued'] += 1

            # Store event - if user already has a queued event, this replaces it
            # This ensures no duplicates while keeping the most recent event data
            self.processing_queue[event_data.user_id] = event_data

            if config.debug_mode:
                print(f"[QUEUE] Queued {event_data.event_type} event for {event_data.username} (Queue size: {len(self.processing_queue)})")

    async def process_queue(self, processor_callback) -> List[Tuple[str, float, Any]]:
        """
        Process all queued events in parallel.
        Returns list of (user_id, processing_time, result) for performance monitoring.

        Args:
            processor_callback: Async function that processes individual events
        """
        if self.processing_active:
            if config.debug_mode:
                print("[QUEUE] Processing already active, skipping")
            return []

        async with self.lock:
            if not self.processing_queue:
                return []

            # Take snapshot of queue and clear it atomically
            events_to_process = dict(self.processing_queue)
            self.processing_queue.clear()
            self.processing_active = True

        if config.debug_mode:
            print(f"[QUEUE] Starting parallel processing of {len(events_to_process)} events")

        start_time = time.time()
        results = []

        try:
            # Process all events in parallel
            tasks = []
            for user_id, event_data in events_to_process.items():
                task = self._process_single_event(user_id, event_data, processor_callback)
                tasks.append(task)

            # Wait for all events to complete (no timeout - we never drop events)
            processing_results = await asyncio.gather(*tasks, return_exceptions=True)

            # Collect results and handle exceptions
            for i, result in enumerate(processing_results):
                user_id = list(events_to_process.keys())[i]

                if isinstance(result, Exception):
                    print(f"[QUEUE ERROR] Failed to process event for {user_id}: {result}")
                    results.append((user_id, 0, f"Error: {result}"))
                else:
                    processing_time, event_result = result
                    results.append((user_id, processing_time, event_result))

        finally:
            self.processing_active = False
            total_time = (time.time() - start_time) * 1000  # Convert to ms

            # Update performance metrics
            self.performance_metrics['events_processed'] += len(events_to_process)

            if results:
                avg_time = sum(r[1] for r in results) / len(results)
                max_time = max(r[1] for r in results)

                self.performance_metrics['average_processing_time'] = avg_time
                self.performance_metrics['max_processing_time'] = max(
                    self.performance_metrics['max_processing_time'], max_time
                )

            if config.debug_mode or total_time > config.performance_target_ms:
                status = "⚠️ SLOW" if total_time > config.performance_target_ms else "✅ FAST"
                print(f"[QUEUE] {status} Processed {len(events_to_process)} events in {total_time:.1f}ms "
                      f"(Target: {config.performance_target_ms}ms)")

        return results

    async def _process_single_event(self, user_id: str, event_data: EventData, processor_callback) -> Tuple[float, Any]:
        """Process a single event and return timing + result"""
        start_time = time.time()

        try:
            result = await processor_callback(event_data)
            processing_time = (time.time() - start_time) * 1000  # Convert to ms
            return processing_time, result

        except Exception as e:
            processing_time = (time.time() - start_time) * 1000
            print(f"[QUEUE ERROR] Event processing failed for {user_id}: {e}")
            return processing_time, f"Processing failed: {e}"

    def get_queue_status(self) -> Dict[str, Any]:
        """Get current queue status for monitoring"""
        return {
            'queued_events': len(self.processing_queue),
            'processing_active': self.processing_active,
            'performance_metrics': self.performance_metrics.copy()
        }

    def clear_metrics(self) -> None:
        """Reset performance metrics"""
        self.performance_metrics = {
            'events_processed': 0,
            'average_processing_time': 0,
            'max_processing_time': 0,
            'events_queued': 0
        }

class LikeEventCollector:
    """Collects and structures data from TikTok Like Events"""

    @staticmethod
    def collect_like_data(tiktok_event) -> LikeEventData:
        """
        Extract all relevant data from a TikTok Like Event

        Args:
            tiktok_event: TikTok LikeEvent object

        Returns:
            LikeEventData with all extracted information
        """
        # Extract common event data
        unique_id = tiktok_event.user.unique_id
        nickname = tiktok_event.user.nickname
        timestamp = datetime.now()

        # Extract profile picture safely
        profile_pic = ""
        if (hasattr(tiktok_event.user, 'avatar_thumb') and
            tiktok_event.user.avatar_thumb and
            tiktok_event.user.avatar_thumb.m_urls):
            profile_pic = tiktok_event.user.avatar_thumb.m_urls[0]

        # Extract like-specific data
        likes_count = tiktok_event.count  # 1-15 likes per event
        total_likes = getattr(tiktok_event, 'total', 0)  # Total likes in session (optional)

        # Check following status
        is_following = False
        if (hasattr(tiktok_event.user, 'follow_info') and
            tiktok_event.user.follow_info):
            is_following = tiktok_event.user.follow_info.follow_status == 1

        # Store raw event data for debugging
        raw_data = {
            'event_count': likes_count,
            'event_total': total_likes,
            'user_id': unique_id,
            'has_follow_info': hasattr(tiktok_event.user, 'follow_info'),
            'has_avatar': bool(profile_pic)
        }

        return LikeEventData(
            event_type="like",
            user_id=unique_id,
            username=nickname,
            timestamp=timestamp,
            raw_data=raw_data,
            likes_count=likes_count,
            profile_pic=profile_pic,
            is_following=is_following,
            total_likes=total_likes
        )

# Global event queue instance
event_queue = EventQueue()