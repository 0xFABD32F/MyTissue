import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

const DEFAULT_API = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8000';
const MOTHER_WIDTH_CM = 300;
const PDF_SAMPLE_CLIENT = {
  nom: 'Client A',
  lignes: [
    { largeur: 120, quantite: 200 },
    { largeur: 90, quantite: 220 },
    { largeur: 85, quantite: 177 },
    { largeur: 80, quantite: 189 },
  ],
};

const SEGMENT_COLORS = ['#2563eb', '#0d9488', '#d97706', '#7c3aed', '#db2777', '#059669'];

function getWidthColor(width) {
  const num = Number(width) || 0;
  return SEGMENT_COLORS[num % SEGMENT_COLORS.length];
}

const CommandeItem = memo(function CommandeItem({ item, onDelete }) {
  return (
    <View style={styles.orderRow}>
      <View style={styles.orderInfo}>
        <Text style={styles.orderClient} numberOfLines={1}>
          {item.client}
        </Text>
        <Text style={styles.orderDetail}>
          {item.quantite} × {item.largeur} cm
        </Text>
      </View>
      <Pressable
        onPress={() => onDelete(item.id)}
        style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={`Supprimer commande ${item.client}`}
      >
        <Text style={styles.deleteBtnText}>Supprimer</Text>
      </Pressable>
    </View>
  );
});

const PatternCard = memo(function PatternCard({ pattern }) {
  const entries = Object.entries(pattern.coupes).sort((a, b) => Number(b[0]) - Number(a[0]));
  const usedWidth = MOTHER_WIDTH_CM - pattern.chute_cm;

  return (
    <View style={styles.patternCard}>
      <View style={styles.patternHeader}>
        <View style={styles.rollBadge}>
          <Text style={styles.rollBadgeText}>{pattern.rouleaux} rouleau{pattern.rouleaux > 1 ? 'x' : ''}</Text>
        </View>
        <Text style={styles.chuteText}>
          Utilisé : {usedWidth} cm · Chute : {pattern.chute_cm} cm
        </Text>
      </View>

      <View style={styles.barContainer}>
        {entries.flatMap(([width, count]) =>
          Array.from({ length: count }).map((_, idx) => {
            const pct = (Number(width) / MOTHER_WIDTH_CM) * 100;
            return (
              <View
                key={`${width}-${idx}`}
                style={[
                  styles.barSegment,
                  { width: `${pct}%`, backgroundColor: getWidthColor(width) },
                ]}
              >
                {pct >= 14 ? <Text style={styles.barSegmentLabel}>{width}</Text> : null}
              </View>
            );
          })
        )}
        {pattern.chute_cm > 0 ? (
          <View
            style={[
              styles.barWaste,
              { width: `${(pattern.chute_cm / MOTHER_WIDTH_CM) * 100}%` },
            ]}
          />
        ) : null}
      </View>

      <Text style={styles.patternFormula}>
        {entries.map(([w, k]) => `${k} × ${w} cm`).join('  +  ')}
      </Text>
    </View>
  );
});

export default function App() {
  const [apiUrl, setApiUrl] = useState(DEFAULT_API);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [nom, setNom] = useState('');
  const [largeur, setLargeur] = useState('');
  const [quantite, setQuantite] = useState('');
  const [commandes, setCommandes] = useState([]);
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [optimizing, setOptimizing] = useState(false);

  const appel = useCallback(
    async (path, options = {}) => {
      const base = apiUrl.trim().replace(/\/+$/, '');
      const response = await fetch(`${base}${path}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
      });
      if (!response.ok) {
        let message = `Erreur ${response.status}`;
        try {
          const data = await response.json();
          if (data?.detail) message = String(data.detail);
        } catch {
          // ignore JSON parse failure on error responses
        }
        throw new Error(message);
      }
      return response.status === 204 ? null : response.json();
    },
    [apiUrl]
  );

  const charger = useCallback(async () => {
    setLoading(true);
    try {
      const data = await appel('/commandes');
      setCommandes(data);
    } catch (e) {
      Alert.alert('Connexion API impossible', `${e.message}\n\nVérifiez l'URL du serveur : ${apiUrl}`);
    } finally {
      setLoading(false);
    }
  }, [appel, apiUrl]);

  useEffect(() => {
    charger();
  }, [charger]);

  const ajouter = useCallback(async () => {
    const w = Number(largeur);
    const q = Number(quantite);
    if (!nom.trim()) {
      Alert.alert('Champ requis', 'Veuillez saisir le nom du client.');
      return;
    }
    if (!Number.isInteger(w) || w <= 0 || w > MOTHER_WIDTH_CM) {
      Alert.alert('Largeur invalide', `La largeur doit être un entier entre 1 et ${MOTHER_WIDTH_CM} cm.`);
      return;
    }
    if (!Number.isInteger(q) || q <= 0) {
      Alert.alert('Quantité invalide', 'La quantité doit être un entier positif.');
      return;
    }
    try {
      await appel('/clients', {
        method: 'POST',
        body: JSON.stringify({
          nom: nom.trim(),
          lignes: [{ largeur: w, quantite: q }],
        }),
      });
      setLargeur('');
      setQuantite('');
      setRes(null);
      await charger();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    }
  }, [appel, charger, largeur, nom, quantite]);

  const chargerExemplePdf = useCallback(async () => {
    try {
      await appel('/clients', {
        method: 'POST',
        body: JSON.stringify(PDF_SAMPLE_CLIENT),
      });
      setRes(null);
      await charger();
    } catch (e) {
      Alert.alert('Erreur', e.message);
    }
  }, [appel, charger]);

  const supprimer = useCallback(
    async (id) => {
      try {
        await appel(`/commandes/${id}`, { method: 'DELETE' });
        setRes(null);
        await charger();
      } catch (e) {
        Alert.alert('Erreur', e.message);
      }
    },
    [appel, charger]
  );

  const optimiser = useCallback(async () => {
    setOptimizing(true);
    try {
      const data = await appel('/optimiser', { method: 'POST' });
      setRes(data);
    } catch (e) {
      Alert.alert('Optimisation impossible', e.message);
    } finally {
      setOptimizing(false);
    }
  }, [appel]);

  const lossPercent = useMemo(() => {
    if (!res || !res.rouleaux) return '0.00';
    return ((res.perte_totale_cm / (res.rouleaux * MOTHER_WIDTH_CM)) * 100).toFixed(2);
  }, [res]);

  const surplusEntries = useMemo(() => {
    if (!res?.surplus) return [];
    return Object.entries(res.surplus).filter(([, qty]) => qty > 0);
  }, [res]);

  const renderHeader = useMemo(
    () => (
      <View>
        <View style={styles.header}>
          <View style={styles.headerTopRow}>
            <View>
              <Text style={styles.title}>MyTissue</Text>
              <Text style={styles.subtitle}>Optimisation de découpe · Rouleau mère {MOTHER_WIDTH_CM} cm</Text>
            </View>
            <Pressable
              onPress={() => setShowApiConfig((prev) => !prev)}
              style={({ pressed }) => [styles.configToggle, pressed && styles.pressed]}
            >
              <Text style={styles.configToggleText}>{showApiConfig ? 'Masquer API' : 'API'}</Text>
            </Pressable>
          </View>

          {showApiConfig ? (
            <View style={styles.apiConfigBox}>
              <Text style={styles.label}>URL du backend FastAPI</Text>
              <TextInput
                style={styles.input}
                value={apiUrl}
                onChangeText={setApiUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://192.168.1.10:8000"
              />
              <Pressable
                onPress={charger}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
              >
                <Text style={styles.secondaryBtnText}>Tester & actualiser</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Nouvelle commande</Text>
          <TextInput
            style={styles.input}
            placeholder="Nom du client"
            placeholderTextColor="#94a3b8"
            value={nom}
            onChangeText={setNom}
          />
          <View style={styles.rowInputs}>
            <TextInput
              style={[styles.input, styles.halfInput]}
              placeholder="Largeur (cm)"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={largeur}
              onChangeText={setLargeur}
            />
            <TextInput
              style={[styles.input, styles.halfInput]}
              placeholder="Quantité"
              placeholderTextColor="#94a3b8"
              keyboardType="numeric"
              value={quantite}
              onChangeText={setQuantite}
            />
          </View>

          <Pressable
            onPress={ajouter}
            style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.primaryBtnText}>Ajouter la ligne</Text>
          </Pressable>

          <Pressable
            onPress={chargerExemplePdf}
            style={({ pressed }) => [styles.ghostBtn, pressed && styles.pressed]}
          >
            <Text style={styles.ghostBtnText}>Charger l'exemple du PDF (Client A)</Text>
          </Pressable>
        </View>

        <View style={styles.listHeaderRow}>
          <Text style={styles.sectionTitle}>Commandes ({commandes.length})</Text>
          {loading ? <ActivityIndicator size="small" color="#2563eb" /> : null}
        </View>
      </View>
    ),
    [apiUrl, charger, chargerExemplePdf, commandes.length, largeur, loading, nom, quantite, showApiConfig, ajouter]
  );

  const renderFooter = useMemo(
    () => (
      <View style={styles.footer}>
        <Pressable
          onPress={optimiser}
          disabled={optimizing || commandes.length === 0}
          style={({ pressed }) => [
            styles.optimizeBtn,
            (optimizing || commandes.length === 0) && styles.disabledBtn,
            pressed && styles.pressed,
          ]}
        >
          {optimizing ? (
            <ActivityIndicator color="#ffffff" />
          ) : (
            <Text style={styles.optimizeBtnText}>Optimiser la découpe</Text>
          )}
        </Pressable>

        {res ? (
          <View style={styles.resultsSection}>
            <View style={styles.resultsTitleRow}>
              <Text style={styles.sectionTitle}>Plan optimal</Text>
              <View style={[styles.statusBadge, res.optimal_prouve ? styles.statusOptimal : styles.statusApprox]}>
                <Text style={styles.statusBadgeText}>
                  {res.optimal_prouve ? 'Optimal prouvé' : 'Limite 30s atteinte'}
                </Text>
              </View>
            </View>

            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{res.rouleaux}</Text>
                <Text style={styles.kpiLabel}>Rouleaux mères</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{res.borne_lp}</Text>
                <Text style={styles.kpiLabel}>Borne LP</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{res.perte_totale_cm} cm</Text>
                <Text style={styles.kpiLabel}>Chute ({lossPercent} %)</Text>
              </View>
            </View>

            {surplusEntries.length > 0 ? (
              <View style={styles.surplusBox}>
                <Text style={styles.surplusTitle}>Surplus généré :</Text>
                <Text style={styles.surplusText}>
                  {surplusEntries.map(([w, q]) => `+${q} × ${w} cm`).join(' · ')}
                </Text>
              </View>
            ) : null}

            {res.plan.map((p, index) => (
              <PatternCard key={index} pattern={p} />
            ))}
          </View>
        ) : null}
      </View>
    ),
    [commandes.length, lossPercent, optimiser, optimizing, res, surplusEntries]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8fafc" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          data={commandes}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => <CommandeItem item={item} onDelete={supprimer} />}
          ListHeaderComponent={renderHeader}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>
                Aucune commande enregistrée. Ajoutez une ligne ou chargez l'exemple du PDF.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  android: {
    elevation: 3,
  },
  default: {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
});

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  flex: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 16,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#0f172a',
  },
  subtitle: {
    fontSize: 13,
    color: '#64748b',
    marginTop: 2,
  },
  configToggle: {
    backgroundColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  configToggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  apiConfigBox: {
    marginTop: 12,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    gap: 10,
    ...cardShadow,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: '#0f172a',
    backgroundColor: '#f8fafc',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  halfInput: {
    flex: 1,
  },
  primaryBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    paddingVertical: 9,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '600',
  },
  ghostBtn: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  ghostBtnText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  orderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  orderInfo: {
    flex: 1,
    marginRight: 12,
  },
  orderClient: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  orderDetail: {
    fontSize: 14,
    color: '#475569',
    marginTop: 2,
  },
  deleteBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteBtnText: {
    color: '#b91c1c',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
  },
  emptyText: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  footer: {
    marginTop: 16,
  },
  optimizeBtn: {
    backgroundColor: '#0d9488',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    ...cardShadow,
  },
  optimizeBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  disabledBtn: {
    opacity: 0.5,
  },
  resultsSection: {
    marginTop: 22,
    gap: 12,
  },
  resultsTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusOptimal: {
    backgroundColor: '#dcfce7',
  },
  statusApprox: {
    backgroundColor: '#fef3c7',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    ...cardShadow,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  kpiLabel: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    textAlign: 'center',
  },
  surplusBox: {
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  surplusTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e40af',
  },
  surplusText: {
    fontSize: 13,
    color: '#1e3a8a',
    marginTop: 2,
  },
  patternCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    gap: 10,
    ...cardShadow,
  },
  patternHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rollBadge: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rollBadgeText: {
    color: '#0369a1',
    fontWeight: '700',
    fontSize: 13,
  },
  chuteText: {
    fontSize: 12,
    color: '#64748b',
  },
  barContainer: {
    height: 28,
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: '#e2e8f0',
  },
  barSegment: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: '#ffffff',
  },
  barSegmentLabel: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  barWaste: {
    height: '100%',
    backgroundColor: '#cbd5e1',
  },
  patternFormula: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
});
