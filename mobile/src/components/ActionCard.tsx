import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAIActions } from '@shared/context/AIActionsContext';
import type { AIAction } from '@shared/types/aiActions';
import { useColors } from '@/theme';
import { Badge, Button, Card } from './ui';

/** One AI-drafted piece of work: read it, approve it, done. */
export function ActionCard({ action }: { action: AIAction }) {
  const c = useColors();
  const { approve, dismiss, reset, statusOf, canAction } = useAIActions();
  const [showWhy, setShowWhy] = useState(false);
  const status = statusOf(action.id);

  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        <Badge label={action.kind} color={c.primary} />
        {action.requiresClinician ? <Badge label="Clinician sign-off" color={c.warning} /> : null}
        {action.confidence > 0 ? <Badge label={`${Math.round(action.confidence)}% confident`} color={c.muted} /> : null}
      </View>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: '600' }}>{action.label}</Text>
      <Text style={{ color: c.muted }}>{action.patientName}</Text>
      <Text style={{ color: c.text }}>{action.detail}</Text>
      {action.booking && action.oneAtATime ? <Text style={{ color: c.muted }}>Requested · {action.source}</Text> : null}

      <Pressable onPress={() => setShowWhy(v => !v)} accessibilityRole="button" hitSlop={8}>
        <Text style={{ color: c.primary, fontWeight: '500' }}>{showWhy ? 'Hide reasoning' : 'Why this?'}</Text>
      </Pressable>
      {showWhy ? <Text style={{ color: c.muted }}>{action.rationale}</Text> : null}

      {status === 'pending' ? (
        canAction(action) ? (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            <Button label="Dismiss" variant="ghost" onPress={() => dismiss(action.id)} />
            <Button label="Approve" onPress={() => approve(action.id)} />
          </View>
        ) : (
          <Text style={{ color: c.muted, fontStyle: 'italic' }}>Waiting on another role to sign this.</Text>
        )
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: status === 'approved' ? c.success : c.muted, fontWeight: '600' }}>
            {status === 'approved' ? action.booking ? 'Booked' : `Approved · ${action.minutesSaved} min saved` : 'Dismissed'}
          </Text>
          <Pressable onPress={() => reset(action.id)} accessibilityRole="button" hitSlop={8}>
            <Text style={{ color: c.primary, fontWeight: '600' }}>Undo</Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}
