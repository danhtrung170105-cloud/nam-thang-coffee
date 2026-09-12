import { Outlet } from 'react-router-dom';
import CustomerHeader from '../components/CustomerHeader';
import Footer from '../components/Footer';
import FloatingActions from '../components/FloatingActions';
import RouteBeans from '../components/RouteBeans';

export default function CustomerLayout() {
  return (
    <>
      <CustomerHeader />
      <main>
        <Outlet />
      </main>
      <RouteBeans />
      <Footer />
      <FloatingActions />
    </>
  );
}
