use std::collections::VecDeque;

const MAX_REWIND_SNAPSHOT_BYTES: usize = 64 * 1024 * 1024;

pub(super) struct RewindSnapshot {
    pub(super) frame_sequence: u64,
    pub(super) state: Vec<u8>,
}

#[derive(Default)]
pub(super) struct RewindBuffer {
    pub(super) snapshots: VecDeque<RewindSnapshot>,
    pub(super) bytes_used: usize,
}

impl RewindBuffer {
    pub(super) fn clear(&mut self) {
        self.snapshots.clear();
        self.bytes_used = 0;
    }

    pub(super) fn capture(
        &mut self,
        frame_sequence: u64,
        state: Vec<u8>,
        max_snapshots: usize,
        max_bytes: usize,
    ) {
        if state.is_empty() || state.len() > max_bytes || state.len() > MAX_REWIND_SNAPSHOT_BYTES {
            return;
        }
        while self.bytes_used + state.len() > max_bytes || self.snapshots.len() >= max_snapshots {
            let Some(oldest) = self.snapshots.pop_front() else {
                break;
            };
            self.bytes_used = self.bytes_used.saturating_sub(oldest.state.len());
        }
        self.bytes_used += state.len();
        self.snapshots.push_back(RewindSnapshot {
            frame_sequence,
            state,
        });
    }

    pub(super) fn take_previous(&mut self, current_frame: u64) -> Option<RewindSnapshot> {
        while self
            .snapshots
            .back()
            .is_some_and(|snapshot| snapshot.frame_sequence >= current_frame)
        {
            if let Some(future) = self.snapshots.pop_back() {
                self.bytes_used = self.bytes_used.saturating_sub(future.state.len());
            }
        }
        let previous = self.snapshots.pop_back()?;
        self.bytes_used = self.bytes_used.saturating_sub(previous.state.len());
        Some(previous)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rewind_buffer_is_memory_bounded_and_discards_the_future_when_branching() {
        let mut buffer = RewindBuffer::default();
        buffer.capture(30, vec![1; 4], 3, 12);
        buffer.capture(60, vec![2; 4], 3, 12);
        buffer.capture(90, vec![3; 4], 3, 12);
        buffer.capture(120, vec![4; 4], 3, 12);
        assert_eq!(buffer.bytes_used, 12);
        assert_eq!(buffer.snapshots.len(), 3);

        let restored = buffer
            .take_previous(150)
            .expect("snapshot before current frame");
        assert_eq!(restored.frame_sequence, 120);
        assert_eq!(restored.state, vec![4; 4]);
        assert_eq!(buffer.bytes_used, 8);

        let restored = buffer.take_previous(120).expect("older branch snapshot");
        assert_eq!(restored.frame_sequence, 90);
        assert_eq!(
            buffer
                .snapshots
                .back()
                .map(|snapshot| snapshot.frame_sequence),
            Some(60)
        );
    }
}
