import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_600SemiBold,
  DMSans_700Bold,
  DMSans_800ExtraBold,
} from '@expo-google-fonts/dm-sans';
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_700Bold,
} from '@expo-google-fonts/playfair-display';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider, useCart } from './src/context/CartContext';
import { ToastProvider } from './src/context/ToastContext';
import LoginScreen from './src/screens/auth/LoginScreen';
import RegisterScreen from './src/screens/auth/RegisterScreen';
import CartScreen from './src/screens/client/CartScreen';
import CatalogueScreen from './src/screens/client/CatalogueScreen';
import CheckoutScreen from './src/screens/client/CheckoutScreen';
import OrdersScreen from './src/screens/client/OrdersScreen';
import ProductDetailScreen from './src/screens/client/ProductDetailScreen';
import OrderDetailScreen from './src/screens/OrderDetailScreen';
import ProfileEditScreen from './src/screens/ProfileEditScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import DistributorCommissionsScreen from './src/screens/distributor/DistributorCommissionsScreen';
import DistributorHomeScreen from './src/screens/distributor/DistributorHomeScreen';
import DistributorOrderDetailScreen from './src/screens/distributor/DistributorOrderDetailScreen';
import DistributorOrdersScreen from './src/screens/distributor/DistributorOrdersScreen';
import DistributorSectorsScreen from './src/screens/distributor/DistributorSectorsScreen';
import DistributorStockScreen from './src/screens/distributor/DistributorStockScreen';
import AdminAccountFormScreen from './src/screens/admin/AdminAccountFormScreen';
import AdminAuditScreen from './src/screens/admin/AdminAuditScreen';
import AdminCatalogScreen from './src/screens/admin/AdminCatalogScreen';
import AdminCommissionEditorScreen from './src/screens/admin/AdminCommissionEditorScreen';
import AdminCommissionsScreen from './src/screens/admin/AdminCommissionsScreen';
import AdminDashboardScreen from './src/screens/admin/AdminDashboardScreen';
import AdminDistributeurFormScreen from './src/screens/admin/AdminDistributeurFormScreen';
import AdminOrdersScreen from './src/screens/admin/AdminOrdersScreen';
import AdminPaymentsScreen from './src/screens/admin/AdminPaymentsScreen';
import AdminProductFormScreen from './src/screens/admin/AdminProductFormScreen';
import AdminStockScreen from './src/screens/admin/AdminStockScreen';
import AdminSyncScreen from './src/screens/admin/AdminSyncScreen';
import AdminTeamScreen from './src/screens/admin/AdminTeamScreen';
import AdminZonesScreen from './src/screens/admin/AdminZonesScreen';
import { colors } from './src/theme';

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const TAB_BAR_HEIGHT = 64;
const TAB_BAR_PADDING_BOTTOM = 8;

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.cream,
    card: colors.paper,
    text: colors.ink,
    primary: colors.burgundy,
    border: colors.line,
  },
};

const TAB_ICONS = {
  ClientCatalogue: 'leaf-outline',
  ClientCart: 'bag-handle-outline',
  ClientOrders: 'receipt-outline',
  ClientProfile: 'person-outline',
  AdminHome: 'speedometer-outline',
  AdminCatalog: 'pricetags-outline',
  AdminStock: 'cube-outline',
  AdminTeam: 'people-outline',
  AdminProfile: 'person-circle-outline',
  CourierHome: 'bicycle-outline',
  CourierOrders: 'receipt-outline',
  CourierStock: 'cube-outline',
  CourierSectors: 'map-outline',
  CourierProfile: 'person-circle-outline',
};

// Barre d'onglets : les icônes et libellés occupent 64 dp, surmontés de l'inset système
// (barre de navigation Android à 3 boutons ou par gestes) pour que la barre remonte
// au-dessus de celle-ci et que le fond papier la prolonge jusqu'au bord de l'écran.
function useTabScreenOptions() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(Number(insets.bottom) || 0, 0);

  return useCallback(
    ({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: colors.burgundy,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: [
        styles.tabBar,
        { height: TAB_BAR_HEIGHT + bottomInset, paddingBottom: TAB_BAR_PADDING_BOTTOM + bottomInset },
      ],
      tabBarLabelStyle: styles.tabLabel,
      tabBarIcon: ({ color, size, focused }) => (
        <Ionicons name={TAB_ICONS[route.name] || 'ellipse-outline'} color={color} size={focused ? size + 1 : size} />
      ),
    }),
    [bottomInset],
  );
}

function ClientTabs() {
  const { count } = useCart();
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs.Navigator screenOptions={screenOptions}>
      <Tabs.Screen name="ClientCatalogue" component={CatalogueScreen} options={{ title: 'Catalogue' }} />
      <Tabs.Screen
        name="ClientCart"
        component={CartScreen}
        options={{
          title: 'Panier',
          tabBarBadge: count > 0 ? count : undefined,
          tabBarBadgeStyle: styles.tabBadge,
        }}
      />
      <Tabs.Screen name="ClientOrders" component={OrdersScreen} options={{ title: 'Commandes' }} />
      <Tabs.Screen name="ClientProfile" component={ProfileScreen} options={{ title: 'Profil' }} />
    </Tabs.Navigator>
  );
}

function AdminTabs() {
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs.Navigator screenOptions={screenOptions}>
      <Tabs.Screen name="AdminHome" component={AdminDashboardScreen} options={{ title: 'Pilotage' }} />
      <Tabs.Screen name="AdminCatalog" component={AdminCatalogScreen} options={{ title: 'Catalogue' }} />
      <Tabs.Screen name="AdminStock" component={AdminStockScreen} options={{ title: 'Stock' }} />
      <Tabs.Screen name="AdminTeam" component={AdminTeamScreen} options={{ title: 'Équipe' }} />
      <Tabs.Screen name="AdminProfile" component={ProfileScreen} options={{ title: 'Profil' }} />
    </Tabs.Navigator>
  );
}

function DistributorTabs() {
  const screenOptions = useTabScreenOptions();
  return (
    <Tabs.Navigator screenOptions={screenOptions}>
      <Tabs.Screen name="CourierHome" component={DistributorHomeScreen} options={{ title: 'Tournée' }} />
      <Tabs.Screen name="CourierOrders" component={DistributorOrdersScreen} options={{ title: 'Commandes' }} />
      <Tabs.Screen name="CourierStock" component={DistributorStockScreen} options={{ title: 'Stock' }} />
      <Tabs.Screen name="CourierSectors" component={DistributorSectorsScreen} options={{ title: 'Secteurs' }} />
      <Tabs.Screen name="CourierProfile" component={ProfileScreen} options={{ title: 'Profil' }} />
    </Tabs.Navigator>
  );
}

function RoleLanding() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.burgundy} />
    </View>
  );
}

function AuthenticatedHome() {
  const { user } = useAuth();
  if (user?.role === 'CLIENT') return <ClientTabs />;
  if (user?.role === 'ADMIN') return <AdminTabs />;
  if (user?.role === 'DISTRIBUTEUR') return <DistributorTabs />;
  return <RoleLanding />;
}

function AppNavigation() {
  const { ready, user } = useAuth();

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.burgundy} />
      </View>
    );
  }

  const role = user?.role;

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: styles.stackContent }}>
        {user ? (
          <>
            <Stack.Screen name="Main" component={AuthenticatedHome} />

            {/* Écrans partagés */}
            <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
            <Stack.Screen name="ProfileEdit" component={ProfileEditScreen} />

            {role === 'CLIENT' ? (
              <>
                <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
                <Stack.Screen name="Checkout" component={CheckoutScreen} />
              </>
            ) : null}

            {role === 'DISTRIBUTEUR' ? (
              <>
                <Stack.Screen name="CourierOrderDetail" component={DistributorOrderDetailScreen} />
                <Stack.Screen name="CourierCommissions" component={DistributorCommissionsScreen} />
              </>
            ) : null}

            {role === 'ADMIN' ? (
              <>
                <Stack.Screen name="AdminOrders" component={AdminOrdersScreen} />
                <Stack.Screen name="AdminPayments" component={AdminPaymentsScreen} />
                <Stack.Screen name="AdminCommissions" component={AdminCommissionsScreen} />
                <Stack.Screen name="AdminCommissionEditor" component={AdminCommissionEditorScreen} />
                <Stack.Screen name="AdminAudit" component={AdminAuditScreen} />
                <Stack.Screen name="AdminSync" component={AdminSyncScreen} />
                <Stack.Screen name="AdminZones" component={AdminZonesScreen} />
                <Stack.Screen name="ProductForm" component={AdminProductFormScreen} />
                <Stack.Screen name="AdminDistributeurForm" component={AdminDistributeurFormScreen} />
                <Stack.Screen name="AdminAccountForm" component={AdminAccountFormScreen} />
              </>
            ) : null}
          </>
        ) : (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    DMSans_700Bold,
    DMSans_800ExtraBold,
    PlayfairDisplay_400Regular,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_700Bold,
  });

  if (fontError) throw fontError;

  if (!fontsLoaded) {
    return (
      <SafeAreaProvider>
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.burgundy} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <StatusBar style="dark" />
            <AppNavigation />
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream,
  },
  stackContent: { backgroundColor: colors.cream },
  tabBar: {
    backgroundColor: colors.paper,
    borderTopColor: colors.line,
    paddingTop: 6,
  },
  tabLabel: {
    fontFamily: 'DMSans_600SemiBold',
    fontSize: 11,
  },
  tabBadge: {
    backgroundColor: colors.burgundy,
    color: colors.cream,
    fontFamily: 'DMSans_700Bold',
    fontSize: 10,
  },
});
