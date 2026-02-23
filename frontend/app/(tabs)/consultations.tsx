import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

export default function ConsultationsScreen() {
  const router = useRouter();
  const [consultations, setConsultations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchConsultations = async (pageNum: number = 1) => {
    try {
      const res = await apiFetch(`/api/consultations?page=${pageNum}&limit=20`);
      if (res.ok) {
        const data = await res.json();
        // Handle both old array format and new paginated format
        const consultList = Array.isArray(data) ? data : (data.data || []);
        const pagination = data.pagination;
        
        if (pageNum === 1) {
          setConsultations(consultList);
        } else {
          setConsultations(prev => [...prev, ...consultList]);
        }
        
        if (pagination) {
          setHasMore(pageNum < pagination.pages);
        } else {
          setHasMore(false);
        }
      }
    } catch (e) { console.error(e); }
    finally { setLoading(false); setRefreshing(false); setLoadingMore(false); }
  };

  useEffect(() => { fetchConsultations(); }, []);

  const loadMore = () => {
    if (!loadingMore && hasMore) {
      setLoadingMore(true);
      const nextPage = page + 1;
      setPage(nextPage);
      fetchConsultations(nextPage);
    }
  };

  const renderItem = ({ item }: any) => (
    <TouchableOpacity
      testID={`consultation-card-${item.consultation_id}`}
      style={styles.card}
      onPress={() => router.push(`/consultation/${item.consultation_id}`)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <View style={[styles.statusBadge, { backgroundColor: item.status === 'completed' ? Colors.status.success + '15' : Colors.status.warning + '15' }]}>
            <View style={[styles.statusDot, { backgroundColor: item.status === 'completed' ? Colors.status.success : Colors.status.warning }]} />
            <Text style={[styles.statusText, { color: item.status === 'completed' ? Colors.status.success : Colors.status.warning }]}>
              {item.status === 'completed' ? 'Completed' : 'In Progress'}
            </Text>
          </View>
        </View>
        <Text style={styles.cardDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
      </View>
      <Text style={styles.cardPatient}>{item.patient_name || 'Unknown Patient'}</Text>
      {item.clinical_record?.chief_complaint && (
        <Text style={styles.cardComplaint} numberOfLines={2}>
          Chief Complaint: {item.clinical_record.chief_complaint}
        </Text>
      )}
      <View style={styles.cardFooter}>
        <View style={styles.langBadge}>
          <Text style={styles.langText}>{item.language?.toUpperCase() || 'EN'}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={Colors.text.tertiary} />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Consultations</Text>
        <TouchableOpacity
          testID="new-consultation-fab"
          style={styles.addBtn}
          onPress={() => router.push('/consultation/new')}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={24} color={Colors.primary.contrast} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={Colors.primary.main} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={consultations}
          renderItem={renderItem}
          keyExtractor={item => item.consultation_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setPage(1); fetchConsultations(1); }} tintColor={Colors.primary.main} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: 20 }} color={Colors.primary.main} /> : null}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={48} color={Colors.text.tertiary} />
              <Text style={styles.emptyText}>No consultations yet</Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/consultation/new')}>
                <Text style={styles.emptyBtnText}>Start First Consultation</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background.default },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.xl, paddingTop: Spacing.l, paddingBottom: Spacing.m },
  title: { fontSize: FontSizes.xxl, fontWeight: '700', color: Colors.text.primary },
  addBtn: { width: 44, height: 44, borderRadius: Radius.full, backgroundColor: Colors.primary.main, justifyContent: 'center', alignItems: 'center', ...Shadows.sm },
  list: { paddingHorizontal: Spacing.xl, paddingBottom: 100 },
  card: {
    backgroundColor: Colors.background.paper, borderRadius: Radius.xl, padding: Spacing.l,
    marginBottom: Spacing.m, ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.s },
  cardHeaderLeft: { flexDirection: 'row', alignItems: 'center' },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.s, paddingVertical: 3, borderRadius: Radius.full },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: Spacing.xs },
  statusText: { fontSize: FontSizes.xs, fontWeight: '600' },
  cardDate: { fontSize: FontSizes.xs, color: Colors.text.tertiary },
  cardPatient: { fontSize: FontSizes.lg, fontWeight: '600', color: Colors.text.primary, marginBottom: Spacing.xs },
  cardComplaint: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginBottom: Spacing.xs },
  cardTranscript: { fontSize: FontSizes.xs, color: Colors.text.tertiary, fontStyle: 'italic' },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.m },
  langBadge: { backgroundColor: Colors.primary.main + '10', paddingHorizontal: Spacing.s, paddingVertical: 2, borderRadius: Radius.s },
  langText: { fontSize: FontSizes.xs, fontWeight: '600', color: Colors.primary.main },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: FontSizes.base, color: Colors.text.tertiary, marginTop: Spacing.m },
  emptyBtn: { marginTop: Spacing.l, backgroundColor: Colors.primary.main, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.m, borderRadius: Radius.l },
  emptyBtnText: { color: Colors.primary.contrast, fontWeight: '600' },
});
