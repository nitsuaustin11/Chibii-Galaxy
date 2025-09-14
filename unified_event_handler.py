import asyncio
import time
from datetime import datetime
from typing import Dict, Any, Optional

from config import config
from event_queue import event_queue, LikeEventCollector, LikeEventData
from like_event_processor import like_processor
from display_data import display_data, NotificationData, NotificationType
from processors import ProcessingResult

class UnifiedStreamEventHandler:
    """
    Unified event handler that processes all stream events through a classified system.
    Currently implements Like Events only, with framework for future event types.

    Event Flow: TikTok Event → Event Data Collection → Event Queue → User Check/Create →
                Event Type Router → Event-Specific Processing → Common Post-Processing → Save & Display
    """

    def __init__(self):
        self.processing_active = False
        self.performance_metrics = {
            'total_events_processed': 0,
            'average_processing_time_ms': 0,
            'like_events_processed': 0,
            'last_cleanup_time': datetime.now()
        }

        # Start background processing task
        self.background_task = None

    def start_processing(self):
        """Start the background event processing task"""
        if self.background_task is None or self.background_task.done():
            self.background_task = asyncio.create_task(self._background_processor())

        if config.debug_mode:
            print("[EVENT HANDLER] Background processing started")

    async def stop_processing(self):
        """Stop the background event processing task"""
        if self.background_task and not self.background_task.done():
            self.background_task.cancel()
            try:
                await self.background_task
            except asyncio.CancelledError:
                pass

        if config.debug_mode:
            print("[EVENT HANDLER] Background processing stopped")

    async def handle_like_event(self, tiktok_event) -> bool:
        """
        Handle a TikTok Like Event through the unified processing system.

        Args:
            tiktok_event: TikTok LikeEvent object from the stream

        Returns:
            bool: True if event was successfully queued for processing
        """
        try:
            # Step 1: Collect event data
            event_data = LikeEventCollector.collect_like_data(tiktok_event)

            # Step 2: Queue event for processing (replaces duplicates)
            await event_queue.queue_event(event_data)

            if config.debug_mode:
                print(f"[EVENT] Queued Like event: {event_data.username} sent {event_data.likes_count} likes")

            return True

        except Exception as e:
            print(f"[EVENT ERROR] Failed to handle Like event: {e}")
            return False

    async def handle_comment_event(self, tiktok_event):
        """Placeholder for Comment Event handling (future implementation)"""
        print(f"[EVENT] Comment event from {tiktok_event.user.nickname} - Not yet implemented")

    async def handle_share_event(self, tiktok_event):
        """Placeholder for Share Event handling (future implementation)"""
        print(f"[EVENT] Share event from {tiktok_event.user.nickname} - Not yet implemented")

    async def handle_follow_event(self, tiktok_event):
        """Placeholder for Follow Event handling (future implementation)"""
        print(f"[EVENT] Follow event from {tiktok_event.user.nickname} - Not yet implemented")

    async def handle_gift_event(self, tiktok_event):
        """Placeholder for Gift Event handling (future implementation)"""
        print(f"[EVENT] Gift event from {tiktok_event.user.nickname} - Not yet implemented")

    async def _background_processor(self):
        """
        Background task that processes queued events continuously.
        Maintains the 200ms performance target while ensuring no events are lost.
        """
        if config.debug_mode:
            print("[PROCESSOR] Background event processing started")

        while True:
            try:
                # Process all queued events
                results = await event_queue.process_queue(self._process_single_event)

                if results:
                    await self._handle_processing_results(results)

                # Small delay to prevent CPU spinning
                await asyncio.sleep(0.01)  # 10ms delay

                # Periodic cleanup every 60 seconds
                current_time = datetime.now()
                if (current_time - self.performance_metrics['last_cleanup_time']).seconds >= 60:
                    await self._periodic_cleanup()
                    self.performance_metrics['last_cleanup_time'] = current_time

            except asyncio.CancelledError:
                if config.debug_mode:
                    print("[PROCESSOR] Background processing cancelled")
                break
            except Exception as e:
                print(f"[PROCESSOR ERROR] Background processing error: {e}")
                await asyncio.sleep(1)  # Wait before retrying

    async def _process_single_event(self, event_data) -> ProcessingResult:
        """
        Process a single event through the appropriate event-specific processor.

        Args:
            event_data: Event data object (LikeEventData, CommentEventData, etc.)

        Returns:
            ProcessingResult with all calculated data
        """
        start_time = time.time()

        try:
            if event_data.event_type == "like":
                # Process Like Event
                result = await like_processor.process_like_event(event_data)

                # Update metrics
                self.performance_metrics['like_events_processed'] += 1

            else:
                # Future event types will be handled here
                raise NotImplementedError(f"Event type '{event_data.event_type}' not yet implemented")

            processing_time = (time.time() - start_time) * 1000
            result.processing_time_ms = processing_time

            # Update performance metrics
            self.performance_metrics['total_events_processed'] += 1

            # Update rolling average
            current_avg = self.performance_metrics['average_processing_time_ms']
            total_events = self.performance_metrics['total_events_processed']
            new_avg = ((current_avg * (total_events - 1)) + processing_time) / total_events
            self.performance_metrics['average_processing_time_ms'] = new_avg

            return result

        except Exception as e:
            processing_time = (time.time() - start_time) * 1000
            print(f"[PROCESSING ERROR] Failed to process {event_data.event_type} event for {event_data.username}: {e}")

            # Return error result
            return ProcessingResult(
                user_id=event_data.user_id,
                username=event_data.username,
                sprites_earned=0,
                total_multiplier=1.0,
                idle_sprites_earned=0,
                combo_activated=False,
                combo_tier=0,
                share_active=False,
                milestones_reached=[],
                achievements_unlocked=[],
                upgrade_stones_earned=0,
                processing_time_ms=processing_time
            )

    async def _handle_processing_results(self, results):
        """
        Handle results from processed events - generate notifications, console output, etc.

        Args:
            results: List of (user_id, processing_time, ProcessingResult) tuples
        """
        for user_id, processing_time, result in results:
            if isinstance(result, ProcessingResult):
                # Generate console output for significant events
                await self._generate_console_output(result)

                # Generate notifications for achievements and milestones
                await self._generate_notifications(result)

                # Log slow processing
                if processing_time > config.performance_target_ms:
                    if config.debug_mode:
                        print(f"⚠️ [SLOW] {result.username}: {processing_time:.1f}ms "
                              f"(Target: {config.performance_target_ms}ms)")

            else:
                # Handle processing errors
                print(f"[RESULT ERROR] {user_id}: {result}")

    async def _generate_console_output(self, result: ProcessingResult):
        """Generate console output for processing results"""
        # Like events with sprites
        if result.sprites_earned > 0:
            idle_text = f" +{result.idle_sprites_earned} idle sprites" if result.idle_sprites_earned > 0 else ""
            combo_text = f" [COMBO TIER {result.combo_tier}]" if result.combo_tier > 0 else ""

            message = (f"[LIKE] {result.username}: +{result.sprites_earned} sprites "
                      f"({result.total_multiplier:.1f}x multiplier){idle_text}{combo_text}")

            display_data.add_console_message(message, priority=2)

        # Combo activation
        if result.combo_activated:
            message = f"[COMBO] {result.username}: COMBO MODE ACTIVATED! Tier {result.combo_tier}"
            display_data.add_console_message(message, priority=1)

        # Milestones
        for milestone in result.milestones_reached:
            if milestone['type'] == 'like_milestone':
                message = (f"[LIKE MILESTONE] {result.username}: sent {milestone['milestone_size']} likes, "
                          f"+{milestone['stones_awarded']} upgrade stone. {milestone['total_stones']} Available.")
                display_data.add_console_message(message, priority=1)

        # Achievements
        for achievement in result.achievements_unlocked:
            message = (f"[ACHIEVEMENT] {result.username}: {achievement} | +1 upgrade stone | "
                      f"{result.upgrade_stones_earned} Available")
            display_data.add_console_message(message, priority=1)

    async def _generate_notifications(self, result: ProcessingResult):
        """Generate notifications for the display system"""
        # Achievement notifications
        for achievement in result.achievements_unlocked:
            notification = NotificationData(
                type=NotificationType.ACHIEVEMENT,
                user_id=result.user_id,
                username=result.username,
                message=f"Unlocked: {achievement}",
                timestamp=datetime.now(),
                priority=1,
                additional_data={'stones_earned': 1}
            )
            display_data.add_notification(notification)

        # Milestone notifications
        for milestone in result.milestones_reached:
            notification = NotificationData(
                type=NotificationType.MILESTONE,
                user_id=result.user_id,
                username=result.username,
                message=f"Reached {milestone['milestone_size']} likes milestone!",
                timestamp=datetime.now(),
                priority=1,
                additional_data=milestone
            )
            display_data.add_notification(notification)

        # Combo notifications
        if result.combo_activated:
            notification = NotificationData(
                type=NotificationType.COMBO_START,
                user_id=result.user_id,
                username=result.username,
                message=f"Combo Mode Activated! Tier {result.combo_tier}",
                timestamp=datetime.now(),
                priority=1,
                additional_data={'tier': result.combo_tier}
            )
            display_data.add_notification(notification)

    async def _periodic_cleanup(self):
        """Perform periodic cleanup of old data"""
        if config.debug_mode:
            print("[CLEANUP] Running periodic cleanup...")

        # Clean up event queue metrics
        event_queue.clear_metrics()

        # Clean up like processor data
        cleanup_stats = await like_processor.cleanup_inactive_data()

        # Clean up display data
        display_data.cleanup_old_data()

        if config.debug_mode:
            print(f"[CLEANUP] Completed. Likes tracking cleaned: {cleanup_stats['likes_tracking_cleaned']}")

    def get_system_status(self) -> Dict[str, Any]:
        """Get comprehensive system status for monitoring"""
        queue_status = event_queue.get_queue_status()
        processor_stats = like_processor.get_processor_stats()
        display_summary = display_data.get_immediate_summary()

        return {
            'event_queue': queue_status,
            'like_processor': processor_stats,
            'display_data': display_summary,
            'performance_metrics': self.performance_metrics.copy(),
            'background_task_active': self.background_task is not None and not self.background_task.done()
        }

    async def force_process_queue(self) -> int:
        """Force immediate processing of all queued events (for testing/debugging)"""
        results = await event_queue.process_queue(self._process_single_event)
        if results:
            await self._handle_processing_results(results)
        return len(results)

# Global unified event handler instance
event_handler = UnifiedStreamEventHandler()