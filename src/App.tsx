import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Login } from './components/Login';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { MedicineManagement } from './components/MedicineManagement';
import { MovementManagement } from './components/MovementManagement';
import { Reports } from './components/Reports';
import { UserManagement } from './components/UserManagement';
import { WarehouseManagement } from './components/WarehouseManagement';
import { Inventory } from './components/Inventory';
import { Audit } from './components/Audit';
import { Medicine, Movement, User, Warehouse } from './types';
import { supabase } from './db';
import { Package } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import { useInactivityTimer } from './hooks/useInactivityTimer';
import { logAuditEvent } from './utils/auditLogger';
import { showNotification } from './utils/notifications';

const AppContent: React.FC = () => {
  const { isAuthenticated, user } = useAuth();
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize inactivity timer
  useInactivityTimer();

  // Reset to dashboard on login
  useEffect(() => {
    if (isAuthenticated) {
      setCurrentPage('dashboard');
    }
  }, [isAuthenticated]);

  // Load data from Supabase
  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        
        // Load medicines
        const { data: dbMedicines, error: medicinesError } = await supabase
          .from('medicamentos')
          .select('*');
        
        if (medicinesError) throw medicinesError;
        
        const medicinesWithStringId = (dbMedicines || []).map(m => ({
          id: m.id,
          name: m.nombre,
          activeIngredient: m.principio_activo,
          concentration: m.concentracion,
          pharmaceuticalForm: m.forma_farmaceutica,
          batch: m.lote,
          expirationDate: m.fecha_vencimiento,
          currentStock: m.cantidad,
          minStock: 10, // Valor por defecto
          warehouseStock: { [m.bodega_id]: m.cantidad },
          requiresSpecialControl: m.control_especial,
          createdAt: m.created_at
        }));
        setMedicines(medicinesWithStringId);

        // Load movements
        const { data: dbMovements, error: movementsError } = await supabase
          .from('movimientos')
          .select(`
            *,
            medicamentos(nombre),
            bodega_origen:bodegas!movimientos_bodega_origen_id_fkey(nombre),
            bodega_destino:bodegas!movimientos_bodega_destino_id_fkey(nombre),
            usuarios(username)
          `);
        
        if (movementsError) throw movementsError;
        
        const movementsWithStringId = (dbMovements || []).map(m => ({
          id: m.id,
          type: m.tipo === 'entrada' ? 'entry' : 'exit',
          medicineId: m.medicamento_id,
          medicineName: m.medicamentos?.nombre || '',
          warehouseId: m.tipo === 'entrada' ? m.bodega_destino_id : m.bodega_origen_id,
          warehouseName: m.tipo === 'entrada' 
            ? (m.bodega_destino?.nombre || '') 
            : (m.bodega_origen?.nombre || ''),
          quantity: m.cantidad,
          userId: m.usuario_id,
          userName: m.usuarios?.username || '',
          notes: m.observaciones || '',
          date: m.created_at
        }));
        setMovements(movementsWithStringId);

        // Load users
        const { data: dbUsers, error: usersError } = await supabase
          .from('usuarios')
          .select('*');
        
        if (usersError) throw usersError;
        
        const usersWithStringId = (dbUsers || []).map(u => ({
          id: u.id,
          username: u.username,
          password: u.password,
          role: u.rol,
          name: u.nombre,
          email: u.email,
          active: u.activo,
          createdAt: u.created_at
        }));
        setUsers(usersWithStringId);

        // Load warehouses
        const { data: dbWarehouses, error: warehousesError } = await supabase
          .from('bodegas')
          .select('*');
        
        if (warehousesError) throw warehousesError;
        
        const warehousesWithStringId = (dbWarehouses || []).map(w => ({
          id: w.id,
          name: w.nombre,
          location: w.ubicacion,
          capacity: w.capacidad,
          active: w.activa,
          createdAt: w.created_at
        }));
        setWarehouses(warehousesWithStringId);

      } catch (error) {
        console.error('Error loading data:', error);
        showNotification.error('Error al cargar los datos del sistema');
      } finally {
        setIsLoading(false);
      }
    };

    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated]);

  // Medicine handlers
  const handleAddMedicine = async (medicine: Omit<Medicine, 'id'>) => {
    try {
      const warehouseId = Object.keys(medicine.warehouseStock)[0];
      const quantity = medicine.warehouseStock[warehouseId] || 0;

      const { data, error } = await supabase
        .from('medicamentos')
        .insert({
          nombre: medicine.name,
          principio_activo: medicine.activeIngredient,
          concentracion: medicine.concentration,
          forma_farmaceutica: medicine.pharmaceuticalForm,
          lote: medicine.batch,
          fecha_vencimiento: medicine.expirationDate,
          cantidad: quantity,
          bodega_id: warehouseId,
          control_especial: medicine.requiresSpecialControl
        })
        .select()
        .single();
      
      if (error) throw error;
      
      const newMedicine: Medicine = {
        id: data.id,
        name: data.nombre,
        activeIngredient: data.principio_activo,
        concentration: data.concentracion,
        pharmaceuticalForm: data.forma_farmaceutica,
        batch: data.lote,
        expirationDate: data.fecha_vencimiento,
        currentStock: data.cantidad,
        minStock: 10,
        warehouseStock: { [data.bodega_id]: data.cantidad },
        requiresSpecialControl: data.control_especial,
        createdAt: data.created_at
      };
      
      setMedicines(prev => [...prev, newMedicine]);
      
      if (user) {
        await logAuditEvent(
          user.id,
          'Creación de medicamento',
          'medicamentos',
          data.id,
          { nombre: medicine.name }
        );
        showNotification.success('Medicamento creado exitosamente');
      }
    } catch (error) {
      console.error('Error adding medicine:', error);
      showNotification.error('Error al crear el medicamento');
    }
  };

  const handleUpdateMedicine = async (id: string, updates: Partial<Medicine>) => {
    try {
      const dbUpdates: any = {};
      
      if (updates.name) dbUpdates.nombre = updates.name;
      if (updates.activeIngredient) dbUpdates.principio_activo = updates.activeIngredient;
      if (updates.concentration) dbUpdates.concentracion = updates.concentration;
      if (updates.pharmaceuticalForm) dbUpdates.forma_farmaceutica = updates.pharmaceuticalForm;
      if (updates.batch) dbUpdates.lote = updates.batch;
      if (updates.expirationDate) dbUpdates.fecha_vencimiento = updates.expirationDate;
      if (updates.currentStock !== undefined) dbUpdates.cantidad = updates.currentStock;
      if (updates.requiresSpecialControl !== undefined) dbUpdates.control_especial = updates.requiresSpecialControl;

      const { error } = await supabase
        .from('medicamentos')
        .update(dbUpdates)
        .eq('id', id);
      
      if (error) throw error;
      
      setMedicines(prev => prev.map(m => m.id === id ? { ...m, ...updates } : m));
      
      if (user) {
        const medicine = medicines.find(m => m.id === id);
        await logAuditEvent(
          user.id,
          'Modificación de medicamento',
          'medicamentos',
          id,
          { nombre: medicine?.name, cambios: updates }
        );
        showNotification.success('Medicamento actualizado exitosamente');
      }
    } catch (error) {
      console.error('Error updating medicine:', error);
      showNotification.error('Error al actualizar el medicamento');
    }
  };

  const handleDeleteMedicine = async (id: string) => {
    try {
      const medicine = medicines.find(m => m.id === id);
      
      const { error } = await supabase
        .from('medicamentos')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      setMedicines(prev => prev.filter(m => m.id !== id));
      
      if (user && medicine) {
        await logAuditEvent(
          user.id,
          'Eliminación de medicamento',
          'medicamentos',
          id,
          { nombre: medicine.name }
        );
        showNotification.success('Medicamento eliminado exitosamente');
      }
    } catch (error) {
      console.error('Error deleting medicine:', error);
      showNotification.error('Error al eliminar el medicamento');
    }
  };

  // Movement handlers
  const handleAddMovement = async (movement: Omit<Movement, 'id'>) => {
    try {
      const { data, error } = await supabase
        .from('movimientos')
        .insert({
          tipo: movement.type === 'entry' ? 'entrada' : 'salida',
          medicamento_id: movement.medicineId,
          bodega_origen_id: movement.type === 'exit' ? movement.warehouseId : null,
          bodega_destino_id: movement.type === 'entry' ? movement.warehouseId : null,
          cantidad: movement.quantity,
          usuario_id: movement.userId,
          observaciones: movement.notes
        })
        .select()
        .single();
      
      if (error) throw error;
      
      const newMovement: Movement = {
        id: data.id,
        type: movement.type,
        medicineId: movement.medicineId,
        medicineName: movement.medicineName,
        warehouseId: movement.warehouseId,
        warehouseName: movement.warehouseName,
        quantity: movement.quantity,
        userId: movement.userId,
        userName: movement.userName,
        notes: movement.notes,
        date: data.created_at
      };
      
      setMovements(prev => [...prev, newMovement]);
      
      if (user) {
        await logAuditEvent(
          user.id,
          `Movimiento de ${movement.type === 'entry' ? 'ingreso' : 'salida'}`,
          'movimientos',
          data.id,
          {
            medicamento: movement.medicineName,
            cantidad: movement.quantity,
            bodega: movement.warehouseName
          }
        );
        showNotification.success(`Movimiento de ${movement.type === 'entry' ? 'ingreso' : 'salida'} registrado exitosamente`);
      }
    } catch (error) {
      console.error('Error adding movement:', error);
      showNotification.error('Error al registrar el movimiento');
    }
  };

  const handleUpdateMedicineStock = async (medicineId: string, warehouseId: string, newStock: number) => {
    try {
      const medicine = medicines.find(m => m.id === medicineId);
      if (medicine) {
        const updatedWarehouseStock = { ...medicine.warehouseStock, [warehouseId]: newStock };
        const totalStock = Object.values(updatedWarehouseStock).reduce((sum, stock) => sum + stock, 0);
        
        const { error } = await supabase
          .from('medicamentos')
          .update({ cantidad: totalStock })
          .eq('id', medicineId)
          .eq('bodega_id', warehouseId);
        
        if (error) throw error;
        
        setMedicines(prev => prev.map(m => 
          m.id === medicineId 
            ? { ...m, warehouseStock: updatedWarehouseStock, currentStock: totalStock } 
            : m
        ));
      }
    } catch (error) {
      console.error('Error updating medicine stock:', error);
    }
  };

  // User handlers
  const handleAddUser = async (newUser: Omit<User, 'id'>) => {
    try {
      const { data, error } = await supabase
        .from('usuarios')
        .insert({
          username: newUser.username,
          password: newUser.password,
          rol: newUser.role,
          nombre: newUser.name,
          email: newUser.email,
          activo: newUser.active
        })
        .select()
        .single();
      
      if (error) throw error;
      
      const createdUser: User = {
        id: data.id,
        username: data.username,
        password: data.password,
        role: data.rol,
        name: data.nombre,
        email: data.email,
        active: data.activo,
        createdAt: data.created_at
      };
      
      setUsers(prev => [...prev, createdUser]);
      showNotification.success('Usuario creado exitosamente');
    } catch (error) {
      console.error('Error adding user:', error);
      showNotification.error('Error al crear el usuario');
    }
  };

  const handleUpdateUser = async (id: string, updates: Partial<User>) => {
    try {
      const dbUpdates: any = {};
      
      if (updates.username) dbUpdates.username = updates.username;
      if (updates.password) dbUpdates.password = updates.password;
      if (updates.role) dbUpdates.rol = updates.role;
      if (updates.name) dbUpdates.nombre = updates.name;
      if (updates.email) dbUpdates.email = updates.email;
      if (updates.active !== undefined) dbUpdates.activo = updates.active;

      const { error } = await supabase
        .from('usuarios')
        .update(dbUpdates)
        .eq('id', id);
      
      if (error) throw error;
      
      setUsers(prev => prev.map(u => u.id === id ? { ...u, ...updates } : u));
      showNotification.success('Usuario actualizado exitosamente');
    } catch (error) {
      console.error('Error updating user:', error);
      showNotification.error('Error al actualizar el usuario');
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      const { error } = await supabase
        .from('usuarios')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      setUsers(prev => prev.filter(u => u.id !== id));
      showNotification.success('Usuario eliminado exitosamente');
    } catch (error) {
      console.error('Error deleting user:', error);
      showNotification.error('Error al eliminar el usuario');
    }
  };

  // Warehouse handlers
  const handleAddWarehouse = async (warehouse: Omit<Warehouse, 'id'>) => {
    try {
      const { data, error } = await supabase
        .from('bodegas')
        .insert({
          nombre: warehouse.name,
          ubicacion: warehouse.location,
          capacidad: warehouse.capacity,
          activa: warehouse.active
        })
        .select()
        .single();
      
      if (error) throw error;
      
      const newWarehouse: Warehouse = {
        id: data.id,
        name: data.nombre,
        location: data.ubicacion,
        capacity: data.capacidad,
        active: data.activa,
        createdAt: data.created_at
      };
      
      setWarehouses(prev => [...prev, newWarehouse]);
      showNotification.success('Bodega creada exitosamente');
    } catch (error) {
      console.error('Error adding warehouse:', error);
      showNotification.error('Error al crear la bodega');
    }
  };

  const handleUpdateWarehouse = async (id: string, updates: Partial<Warehouse>) => {
    try {
      const dbUpdates: any = {};
      
      if (updates.name) dbUpdates.nombre = updates.name;
      if (updates.location) dbUpdates.ubicacion = updates.location;
      if (updates.capacity !== undefined) dbUpdates.capacidad = updates.capacity;
      if (updates.active !== undefined) dbUpdates.activa = updates.active;

      const { error } = await supabase
        .from('bodegas')
        .update(dbUpdates)
        .eq('id', id);
      
      if (error) throw error;
      
      setWarehouses(prev => prev.map(w => w.id === id ? { ...w, ...updates } : w));
      showNotification.success('Bodega actualizada exitosamente');
    } catch (error) {
      console.error('Error updating warehouse:', error);
      showNotification.error('Error al actualizar la bodega');
    }
  };

  const handleDeleteWarehouse = async (id: string) => {
    try {
      const { error } = await supabase
        .from('bodegas')
        .delete()
        .eq('id', id);
      
      if (error) throw error;
      
      setWarehouses(prev => prev.filter(w => w.id !== id));
      showNotification.success('Bodega eliminada exitosamente');
    } catch (error) {
      console.error('Error deleting warehouse:', error);
      showNotification.error('Error al eliminar la bodega');
    }
  };

  if (!isAuthenticated) {
    return <Login />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Cargando datos del sistema...</p>
        </div>
      </div>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard medicines={medicines} movements={movements} warehouses={warehouses} />;
      case 'medicines':
        return (user?.role === 'regente' || user?.role === 'administrador') ? (
          <MedicineManagement
            medicines={medicines}
            onAddMedicine={handleAddMedicine}
            onUpdateMedicine={handleUpdateMedicine}
            onDeleteMedicine={handleDeleteMedicine}
          />
        ) : (
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-gray-900 mb-2">Acceso Restringido</h3>
              <p className="text-gray-600">Solo los regentes y administradores pueden gestionar medicamentos.</p>
            </div>
          </div>
        );
      case 'movements':
        return (
          <MovementManagement
            medicines={medicines}
            movements={movements}
            warehouses={warehouses}
            onAddMovement={handleAddMovement}
            onUpdateMedicineStock={handleUpdateMedicineStock}
          />
        );
      case 'reports':
        return <Reports medicines={medicines} movements={movements} warehouses={warehouses} />;
      case 'inventory':
        return <Inventory medicines={medicines} warehouses={warehouses} />;
      case 'warehouses':
        return user?.role === 'administrador' ? (
          <WarehouseManagement
            warehouses={warehouses}
            onAddWarehouse={handleAddWarehouse}
            onUpdateWarehouse={handleUpdateWarehouse}
            onDeleteWarehouse={handleDeleteWarehouse}
          />
        ) : null;
      case 'users':
        return user?.role === 'administrador' ? (
          <UserManagement
            users={users}
            onAddUser={handleAddUser}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
          />
        ) : null;
      case 'audit':
        return user?.role === 'administrador' ? <Audit /> : null;
      default:
        return <Dashboard medicines={medicines} movements={movements} warehouses={warehouses} />;
    }
  };

  return (
    <Layout currentPage={currentPage} onPageChange={setCurrentPage}>
      {renderPage()}
    </Layout>
  );
};

function App() {
  return (
    <AuthProvider>
      <AppContent />
      <Toaster />
    </AuthProvider>
  );
}

export default App;
