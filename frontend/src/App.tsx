import { Route, Routes } from 'react-router'
import {
  AdminRoute,
  AdminShell,
  AppLayout,
  ProtectedRoute,
} from './components'
import {
  CartPage,
  CatalogPage,
  HomePage,
  NotFoundPage,
  ProductPage,
} from './store-pages'
import {
  AccountShell,
  CheckoutPage,
  LoginPage,
  OrderDetailPage,
  OrdersPage,
  OrderSuccessPage,
  ProfilePage,
  RegisterPage,
} from './user-pages'
import {
  AdminCategoriesPage,
  AdminDashboardPage,
  AdminOrdersPage,
  AdminProductsPage,
} from './admin-pages'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="catalog" element={<CatalogPage />} />
        <Route path="products/:slug" element={<ProductPage />} />
        <Route path="cart" element={<CartPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="order-success/:id" element={<OrderSuccessPage />} />
          <Route path="account" element={<AccountShell />}>
            <Route index element={<ProfilePage />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="orders/:id" element={<OrderDetailPage />} />
          </Route>
        </Route>

        <Route element={<AdminRoute />}>
          <Route path="admin" element={<AdminShell />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
