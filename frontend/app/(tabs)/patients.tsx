import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList, ActivityIndicator, RefreshControl, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSizes, Radius, Shadows } from '../../src/utils/theme';
import { apiFetch } from '../../src/utils/api';

export default function PatientsScreen() {
  const router = useRouter();
  const [patients, setPatients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const fetchPatients = async (pageNum: number = 1, searchQuery: string = '') => {
    try {
      const params = new URLSearchParams({ page: pageNum.toString(), limit: '20' });
      if (searchQuery) params.append('search', searchQuery);
      const res = await apiFetch(`/api/patients?${params}`);
      if (res.ok) {
        const data = await res.json();
        // Handle both old array format and new paginated format
        const patientList = Array.isArray(data) ? data : (data.data || []);
        const pagination = data.pagination;
        
        if (pageNum === 1) {
          setPatients(patientList);
        } else {
          setPatients(prev => [...prev, ...patientList]);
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

  useEffect(() => { fetchPatients(1, search); }, []);

  const handleSearch = (text: string) => {
    setSearch(text);
    setPage(1);
    setLoading(true);
    fetchPatients(1, text);
  };

  const loadMore = () => {
    if (!loadingMore && hasMore) {
      setLoadingMore(true);
      const nextPage = page + 1;
      setPage(nextPage);
      fetchPatients(nextPage, search);
    }
  };

  const renderPatient = ({ item }: any) => (
    <TouchableOpacity
      testID={`patient-card-${item.patient_id}`}
      style={styles.card}
      onPress={() => router.push(`/patient/${item.patient_id}`)}
      activeOpacity={0.7}
    >
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{item.name.charAt(0).toUpperCase()}</Text>
      </View>
      <View style={styles.cardInfo}>
        <Text style={styles.cardName}>{item.name}</Text>
        <Text style={styles.cardDetail}>{item.age}y | {item.gender} {item.blood_group ? `| ${item.blood_group}` : ''}</Text>
        {item.phone && <Text style={styles.cardPhone}>{item.phone}</Text>}
      </View>
      <View style={styles.cardRight}>
        <Text style={styles.consultCount}>{item.consultation_count || 0}</Text>
        <Text style={styles.consultLabel}>visits</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Patients</Text>
        <TouchableOpacity
          testID="add-patient-btn"
          style={styles.addBtn}
          onPress={() => router.push('/patient/new')}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={24} color={Colors.primary.contrast} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={Colors.text.tertiary} />
        <TextInput
          testID="search-patients-input"
          style={styles.searchInput}
          value={search}
          onChangeText={handleSearch}
          placeholder="Search patients..."
          placeholderTextColor={Colors.text.tertiary}
        />
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={Colors.primary.main} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={patients}
          renderItem={renderPatient}
          keyExtractor={item => item.patient_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setPage(1); fetchPatients(1, search); }} tintColor={Colors.primary.main} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: 20 }} color={Colors.primary.main} /> : null}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={48} color={Colors.text.tertiary} />
              <Text style={styles.emptyText}>No patients found</Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/patient/new')}>
                <Text style={styles.emptyBtnText}>Add First Patient</Text>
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
  searchContainer: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper,
    marginHorizontal: Spacing.xl, borderRadius: Radius.m, paddingHorizontal: Spacing.m,
    borderWidth: 1, borderColor: Colors.border.light, marginBottom: Spacing.m,
  },
  searchInput: { flex: 1, paddingVertical: Spacing.m, paddingHorizontal: Spacing.s, fontSize: FontSizes.base, color: Colors.text.primary },
  list: { paddingHorizontal: Spacing.xl, paddingBottom: 100 },
  card: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.background.paper,
    borderRadius: Radius.l, padding: Spacing.l, marginBottom: Spacing.s,
    ...Shadows.sm, borderWidth: 1, borderColor: Colors.border.light,
  },
  avatar: { width: 48, height: 48, borderRadius: Radius.full, backgroundColor: Colors.primary.light + '30', justifyContent: 'center', alignItems: 'center', marginRight: Spacing.m },
  avatarText: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.primary.main },
  cardInfo: { flex: 1 },
  cardName: { fontSize: FontSizes.base, fontWeight: '600', color: Colors.text.primary },
  cardDetail: { fontSize: FontSizes.sm, color: Colors.text.secondary, marginTop: 2 },
  cardPhone: { fontSize: FontSizes.xs, color: Colors.text.tertiary, marginTop: 2 },
  cardRight: { alignItems: 'center' },
  consultCount: { fontSize: FontSizes.lg, fontWeight: '700', color: Colors.primary.main },
  consultLabel: { fontSize: FontSizes.xs, color: Colors.text.tertiary },
  empty: { alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: FontSizes.base, color: Colors.text.tertiary, marginTop: Spacing.m },
  emptyBtn: { marginTop: Spacing.l, backgroundColor: Colors.primary.main, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.m, borderRadius: Radius.l },
  emptyBtnText: { color: Colors.primary.contrast, fontWeight: '600' },
});
