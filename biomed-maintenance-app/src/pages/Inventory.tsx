import { useState, useEffect, useMemo } from 'react';
import { 
  Plus, Search, Filter, X, Loader2, RefreshCw, 
  Activity, Edit, Download, Save, Calendar, 
  FileText, FileCheck, FileSpreadsheet 
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { HistoryReportEditor } from '../components/HistoryReportEditor';
import { formatDate, formatDateForInput } from '../utils/dateUtils';
import { generateCorrectivePDF } from '../utils/pdfCorrectiveGenerator';
import { getEnrichedEquipmentSpecs } from '../utils/equipmentCatalogSpecs';

const Inventory = () => {
  const { user } = useAuth();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedEquipment, setSelectedEquipment] = useState<any | null>(null);
  const [localInventory, setLocalInventory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isEditLogModalOpen, setIsEditLogModalOpen] = useState(false);
  const [isHistoryReportOpen, setIsHistoryReportOpen] = useState(false);
  const [equipmentHistory, setEquipmentHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<any>(null);
  const [editLogData, setEditLogData] = useState<any>(null);
  const [editEqData, setEditEqData] = useState<any>({});
  const [newEqData, setNewEqData] = useState({ 
    equipo: '', marca: '', modelo: '', numero_serie: '', id_unico: '', ubicacion: '', servicio: '', estado: 'BUENO', riesgo: 'I' 
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedEquipment) return;
    
    setLoading(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${selectedEquipment.id_unico}_${Date.now()}.${fileExt}`;
      const filePath = `photos/${fileName}`;

      // 1. Subir al Storage de Supabase (Bucket: 'equipment-images')
      const { error: uploadError } = await supabase.storage
        .from('equipment-images')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      // 2. Obtener URL pública
      const { data: { publicUrl } } = supabase.storage
        .from('equipment-images')
        .getPublicUrl(filePath);

      // 3. Actualizar la base de datos con la nueva URL
      const { error: dbError } = await supabase
        .from('equipments')
        .update({ foto_url: publicUrl })
        .eq('id', selectedEquipment.id);

      if (dbError) throw dbError;

      // 4. Actualizar estado local
      const updatedEq = { ...selectedEquipment, foto_url: publicUrl };
      setSelectedEquipment(updatedEq);
      setLocalInventory(prev => prev.map(item => item.id === updatedEq.id ? updatedEq : item));
      
      alert('¡Foto cargada y guardada correctamente en Supabase!');
    } catch (error: any) {
      console.error('Error uploading image:', error);
      alert('Error al subir la imagen: ' + (error.message || 'Verifica que el bucket "equipment-images" esté creado en Supabase.'));
    } finally {
      setLoading(false);
    }
  };

  // Cargar datos desde Supabase
  const fetchEquipments = async () => {
    setLoading(true);
    let allData: any[] = [];
    let page = 0;
    const pageSize = 1000;
    let hasMore = true;

    while (hasMore) {
      const { data, error } = await supabase
        .from('equipments')
        .select('*')
        .range(page * pageSize, (page + 1) * pageSize - 1)
        .order('id_unico', { ascending: true });

      if (error) {
        console.error('Error fetching equipments:', error);
        hasMore = false;
      } else if (data && data.length > 0) {
        allData = [...allData, ...data];
        if (data.length < pageSize) {
          hasMore = false;
        } else {
          page++;
        }
      } else {
        hasMore = false;
      }
    }

    setLocalInventory(allData);
    setLoading(false);
  };

  useEffect(() => {
    fetchEquipments();
  }, []);

  // Cargar historial al seleccionar equipo
  useEffect(() => {
    if (selectedEquipment) {
      fetchEquipmentHistory(selectedEquipment.id, selectedEquipment.id_unico);
    } else {
      setEquipmentHistory([]);
    }
  }, [selectedEquipment]);

  const fetchEquipmentHistory = async (eqId: string, idUnico: string) => {
    setLoadingHistory(true);
    try {
      // 1. Logs de mantenimiento (maintenance_logs)
      const { data: logs, error: logsError } = await supabase
        .from('maintenance_logs')
        .select('*')
        .eq('equipment_id', eqId)
        .order('executed_at', { ascending: false });

      // 2. Correctivos formales (correctivos_husj)
      const { data: correctivos, error: corrError } = await supabase
        .from('correctivos_husj')
        .select('*')
        .eq('activo_fijo', idUnico)
        .order('fecha_creacion', { ascending: false });

      if (logsError || corrError) throw logsError || corrError;

      // Sets para identificar duplicados rápido (soportando números y strings)
      const correctivoReportNos = new Set((correctivos || []).map(c => String(c.no_reporte)).filter(Boolean));
      const correctivoIds = new Set((correctivos || []).map(c => String(c.id)).filter(Boolean));

      // Filtrar logs de mantenimiento para no mostrar duplicados de correctivos
      const filteredLogs = (logs || []).filter(l => {
        if (l.checks?.type !== 'CORRECTIVE') return true;
        
        const reportNo = String(l.report_id || l.checks?.report_no || '');
        const protocolId = String(l.checks?.protocol_id || '');

        if ((reportNo && correctivoReportNos.has(reportNo)) || (protocolId && correctivoIds.has(protocolId))) {
          return false; // Es un duplicado, se descarta el log simple de la bitácora
        }
        return true;
      });

      const combined = [
        ...filteredLogs.map(l => ({ 
          id: l.id, 
          table: 'maintenance_logs', 
          date: l.executed_at, 
          type: l.checks?.type === 'CORRECTIVE' ? 'CORRECTIVO' : 'PREVENTIVO', 
          report_id: l.report_id || l.checks?.report_no, 
          technician: l.checks?.technician || 'SISTEMA',
          action: l.notes || 'Revisión periódica',
          raw: l
        })),
        ...(correctivos || []).map(c => ({ 
          id: c.id, 
          table: 'correctivos_husj', 
          date: c.fecha_creacion, 
          type: 'CORRECTIVE', 
          report_id: c.no_reporte, 
          technician: c.tecnico, 
          action: c.accion || c.descripcion,
          raw: c
        }))
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      setEquipmentHistory(combined);
    } catch (err) {
      console.error("Error cargando historial:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDeleteActivity = async (item: any) => {
    if (!confirm(`¿Estás seguro de eliminar el reporte #${item.report_id}? Esta acción es irreversible.`)) return;
    
    setLoadingHistory(true);
    try {
      if (item.table === 'correctivos_husj') {
        // 1. Borrar de la tabla de correctivos
        const { error: corrError } = await supabase
          .from('correctivos_husj')
          .delete()
          .eq('no_reporte', item.report_id || item.raw.no_reporte);
        
        if (corrError) throw corrError;

        // 2. Borrar también de la bitácora cualquier rastro vinculado
        const { error: logError } = await supabase
          .from('maintenance_logs')
          .delete()
          .or(`report_id.eq.${item.report_id || item.raw.no_reporte},checks->>report_no.eq.${item.report_id || item.raw.no_reporte}`);
        
        if (logError) console.error("Error al limpiar bitácora:", logError);

      } else {
        // Borrar log simple
        const { error } = await supabase
          .from('maintenance_logs')
          .delete()
          .eq('id', item.id);
        if (error) throw error;
      }
      
      setEquipmentHistory(prev => prev.filter(a => a.id !== item.id));
      alert('Registro eliminado correctamente.');
    } catch (err: any) {
      alert('Error al eliminar: ' + err.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleUpdateLog = async () => {
    if (!editLogData) return;
    setLoadingHistory(true);
    try {
      const { id, table, action, date } = editLogData;
      
      const updatePayload: any = {};
      if (table === 'maintenance_logs') {
        updatePayload.notes = action;
        updatePayload.executed_at = date;
      } else {
        updatePayload.accion = action;
        updatePayload.fecha_creacion = date;
      }

      const { error } = await supabase
        .from(table)
        .update(updatePayload)
        .eq('id', id);

      if (error) throw error;
      
      setEquipmentHistory(prev => prev.map(a => a.id === id ? { ...a, action, date } : a));
      setIsEditLogModalOpen(false);
      alert('Registro actualizado.');
    } catch (err: any) {
      alert('Error al actualizar: ' + err.message);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleDownloadPDF = async (target?: any) => {
    const eq = target || selectedEquipment;
    if (!eq) return;
    try {
      const { generateProfilePDF } = await import('../utils/pdfProfileGenerator');
      await generateProfilePDF(eq);
    } catch (error: any) {
      console.error('Error generando el PDF:', error);
      alert('Error al generar PDF de Hoja de Vida: ' + (error?.message || error));
    }
  };

  const handleDownloadExcel = async (target?: any) => {
    const eq = target || selectedEquipment;
    if (!eq) return;
    try {
      const { generateProfileExcel } = await import('../utils/excelProfileGenerator');
      await generateProfileExcel(eq);
    } catch (error: any) {
      console.error('Error generando el Excel:', error);
      alert('Error al generar Excel de Hoja de Vida: ' + (error?.message || error));
    }
  };

  const handleAddNewEq = async (andDownloadFormat?: 'pdf' | 'excel') => {
    if (!newEqData.equipo || !newEqData.id_unico) {
      alert('Por favor complete al menos el nombre del equipo y el activo fijo.');
      return;
    }
    setLoading(true);
    
    const { data, error } = await supabase
      .from('equipments')
      .insert([newEqData])
      .select();

    if (error) {
      alert('Error al guardar el equipo: ' + error.message);
    } else {
      const createdItem = data[0];
      setLocalInventory(prev => [createdItem, ...prev]);
      setIsAddModalOpen(false);
      setNewEqData({ equipo: '', marca: '', modelo: '', numero_serie: '', id_unico: '', ubicacion: '', servicio: '', estado: 'BUENO', riesgo: 'I' });
      
      if (andDownloadFormat === 'pdf') {
        setTimeout(() => handleDownloadPDF(createdItem), 150);
      } else if (andDownloadFormat === 'excel') {
        setTimeout(() => handleDownloadExcel(createdItem), 150);
      }
    }
    setLoading(false);
  };

  const handleSaveEditEq = async () => {
    if(!editEqData.id_unico) return;
    setLoading(true);
    
    const { id, created_at, ...updateData } = editEqData; // No actualizar IDs ni fecha creación

    const { error } = await supabase
      .from('equipments')
      .update(updateData)
      .eq('id', id);

    if (error) {
      alert('Error al actualizar: ' + error.message);
    } else {
      await fetchEquipments(); // Recargar para ver cambios
      setSelectedEquipment(editEqData);
      setIsEditModalOpen(false);
    }
    setLoading(false);
  };
  
  const filteredData = useMemo(() => {
    if (!searchTerm) return localInventory.slice(0, 5000);
    
    const lowerTheme = searchTerm.toLowerCase();
    return localInventory.filter(item => 
      String(item.equipo || '').toLowerCase().includes(lowerTheme) ||
      String(item.id_unico || '').toLowerCase().includes(lowerTheme) ||
      String(item.marca || '').toLowerCase().includes(lowerTheme) ||
      String(item.modelo || '').toLowerCase().includes(lowerTheme) ||
      String(item.ubicacion || '').toLowerCase().includes(lowerTheme) ||
      String(item.servicio || '').toLowerCase().includes(lowerTheme)
    ).slice(0, 5000);
  }, [searchTerm, localInventory]);

  const getStatusStyle = (estado: string) => {
    const status = String(estado || '').toLowerCase();
    if (status.includes('bueno') || status.includes('funcional') || status.includes('operativo')) {
      return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30 shadow-[0_0_10px_rgba(52,211,153,0.2)]";
    }
    if (status.includes('mantenimiento') || status.includes('reparacion')) {
      return "bg-orange-500/20 text-orange-300 border-orange-500/30 shadow-[0_0_10px_rgba(251,146,60,0.2)]";
    }
    if (status.includes('malo') || status.includes('baja') || status.includes('falla')) {
      return "bg-rose-500/20 text-rose-300 border-rose-500/30 shadow-[0_0_10px_rgba(244,63,94,0.2)]";
    }
    return "bg-slate-500/20 text-slate-300 border-slate-500/30 shadow-[0_0_10px_rgba(148,163,184,0.2)]";
  };

  const getRiskStyle = (risk: string) => {
    const r = String(risk || '').toLowerCase();
    if (r.includes('alto') || r.includes('iii')) return "text-rose-400 font-medium drop-shadow-[0_0_5px_rgba(244,63,94,0.5)]";
    if (r.includes('medio') || r.includes('ii')) return "text-amber-400 font-medium drop-shadow-[0_0_5px_rgba(251,191,36,0.5)]";
    if (r.includes('bajo') || r.includes('i')) return "text-emerald-400 font-medium drop-shadow-[0_0_5px_rgba(52,211,153,0.5)]";
    return "text-white/60";
  };



  return (
    <div className="flex-1 p-4 md:p-6 lg:p-10 overflow-y-auto h-screen relative z-10 custom-scrollbar">
      <header className="mb-8 md:mb-12 flex flex-col md:flex-row justify-between items-start md:items-end gap-6 backdrop-blur-sm">
        <div>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-semibold text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 to-amber-500 drop-shadow-[0_0_15px_rgba(253,224,71,0.3)] tracking-wide">
            Inventario Centralizado ({localInventory.length})
          </h2>
          <p className="text-white/60 font-light mt-2 md:mt-3 text-base md:text-lg tracking-wide">
            Base de datos en tiempo real de Supabase HUSJ.
          </p>
        </div>
        <div className="flex flex-row gap-4 w-full md:w-auto">
          <button onClick={fetchEquipments} className="p-3 rounded-2xl bg-white/5 border border-white/10 text-white/50 hover:text-white transition-all flex-none">
            <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
          </button>
          <button onClick={() => setIsAddModalOpen(true)} className="flex-1 md:flex-none px-6 py-3 rounded-2xl bg-gradient-to-r from-orange-400 to-amber-500 text-white font-medium hover:scale-105 transition-all shadow-[0_0_20px_rgba(245,158,11,0.4)] border border-orange-300/50 flex items-center justify-center gap-2 text-sm md:text-base">
            <Plus size={18} /> <span className="hidden sm:inline">Agregar</span> Equipo
          </button>
        </div>
      </header>

      {/* Barra de búsqueda */}
      <div className="bg-white/5 border border-white/10 rounded-3xl p-4 md:p-5 lg:p-6 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.3)] mb-8 flex flex-col gap-3">
        <div className="flex flex-col md:flex-row gap-4 md:gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40 group-focus-within:text-orange-400 transition-colors" size={20} />
            <input 
              type="text" 
              placeholder="Buscar por placa, nombre, marca o servicio..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-black/20 border border-white/10 rounded-2xl py-3 pl-12 pr-4 text-white font-light placeholder:text-white/30 focus:outline-none focus:border-orange-400/50 focus:ring-1 focus:ring-orange-400/50 transition-all shadow-inner text-sm md:text-base"
            />
          </div>
          <button className="px-6 py-3 rounded-2xl bg-white/5 border border-white/10 text-white/80 font-light tracking-wide hover:bg-white/10 hover:border-white/30 transition-all flex items-center justify-center gap-2 flex-none">
            <Filter size={18} className="text-orange-400 drop-shadow-[0_0_8px_rgba(251,146,60,0.8)]" /> Filtros
          </button>
        </div>
        {(searchTerm.trim() !== '') && (
          <div className="text-white/50 text-xs px-2 tracking-wide font-light animate-in fade-in slide-in-from-top-2 duration-300">
            Se {filteredData.length === 1 ? 'encontró' : 'encontraron'} <span className="text-orange-400 font-semibold">{filteredData.length}</span> {filteredData.length === 1 ? 'equipo' : 'equipos'}.
          </div>
        )}
      </div>

      {/* Tabla/Cards Principal */}
      <div className="bg-white/5 border border-white/10 rounded-3xl p-1 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.3)] overflow-hidden">
        {loading && localInventory.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-20 md:p-32 gap-4">
            <Loader2 className="w-10 h-10 text-orange-400 animate-spin" />
            <p className="text-white/40 font-light tracking-widest text-sm uppercase">Cargando Nube HUSJ...</p>
          </div>
        ) : (
          <div className="w-full bg-black/10 rounded-[22px] overflow-hidden">
            <div className="max-h-[600px] overflow-y-auto custom-scrollbar">
              
              {/* Desktop Table */}
              <table className="w-full text-left border-collapse hidden md:table">
                <thead className="sticky top-0 z-20 backdrop-blur-3xl bg-black/40 border-b border-white/10">
                  <tr>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px] w-16">Foto</th>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px]">Placa / Cód</th>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px]">Equipo</th>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px]">Servicio</th>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px]">Estado</th>
                    <th className="py-4 px-6 text-white/50 font-light tracking-widest uppercase text-[11px]">Riesgo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredData.map((item, idx) => (
                    <tr key={item.id || idx} onClick={() => setSelectedEquipment(item)} className="hover:bg-white/5 transition-colors group cursor-pointer">
                      <td className="py-4 px-6">
                        <div className="w-12 h-12 rounded-xl bg-black/40 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                          {item.foto_url ? (
                            <img src={item.foto_url} alt={item.equipo} className="w-full h-full object-contain p-1 opacity-80 group-hover:opacity-100 transition-opacity drop-shadow-md" />
                          ) : (
                            <Activity size={18} className="text-white/20" />
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <span className="text-white/80 font-medium tracking-wide">{item.id_unico || '-'}</span>
                        <span className="block text-white/30 text-[10px] uppercase font-light mt-1">S/N: {item.numero_serie || 'N/A'}</span>
                      </td>
                      <td className="py-4 px-6">
                        <p className="text-white/90 font-medium">{item.equipo || 'Desconocido'}</p>
                        <p className="text-white/40 text-[11px] mt-1 font-light uppercase tracking-wide">
                          {item.marca || 'S/M'} {item.modelo ? `/ ${item.modelo}` : ''}
                        </p>
                      </td>
                      <td className="py-4 px-6">
                        <p className="text-white/70 font-light text-sm">{item.servicio || item.ubicacion || 'No Asignado'}</p>
                      </td>
                      <td className="py-4 px-6">
                        <span className={`px-3 py-1 rounded-full border text-[10px] tracking-wider uppercase font-medium ${getStatusStyle(item.estado)}`}>
                          {item.estado || 'S/E'}
                        </span>
                      </td>
                      <td className={`py-4 px-6 text-sm uppercase tracking-wide ${getRiskStyle(item.riesgo)}`}>
                        {item.riesgo || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y divide-white/5">
                {filteredData.map((item, idx) => (
                  <div key={item.id || idx} onClick={() => setSelectedEquipment(item)} className="p-4 hover:bg-white/5 active:bg-white/10 transition-colors cursor-pointer flex gap-4">
                    {/* Thumbnail Móvil */}
                    <div className="w-16 h-16 shrink-0 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-center overflow-hidden shadow-inner">
                       {item.foto_url ? (
                         <img src={item.foto_url} alt={item.equipo} className="w-full h-full object-contain p-1.5 drop-shadow-md" />
                       ) : (
                         <Activity size={24} className="text-white/20" />
                       )}
                    </div>
                    {/* Details */}
                    <div className="flex-1 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <span className="text-orange-400 font-mono text-sm">#{item.id_unico || '-'}</span>
                          <h4 className="text-white font-medium text-base mt-1 leading-tight">{item.equipo || 'Desconocido'}</h4>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full border text-[8px] tracking-wider uppercase font-bold ${getStatusStyle(item.estado)}`}>
                          {item.estado || 'S/E'}
                        </span>
                      </div>
                      <div className="flex justify-between items-end">
                        <div className="text-white/40 text-xs uppercase tracking-wide">
                          <p className="truncate max-w-[150px]">{item.marca || 'S/M'} {item.modelo ? `/ ${item.modelo}` : ''}</p>
                          <p className="mt-1 text-[10px] truncate max-w-[150px]">{item.servicio || item.ubicacion || 'No Asignado'}</p>
                        </div>
                        <span className={`text-[9px] font-bold uppercase ${getRiskStyle(item.riesgo)}`}>
                          Riesgo {item.riesgo || '-'}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {filteredData.length === 0 && !loading && (
                <div className="p-16 text-center text-white/30 font-light tracking-wide italic">
                  No hay resultados para esta búsqueda.
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modal Detalle (Hoja de Vida) */}
      {selectedEquipment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xl" onClick={() => setSelectedEquipment(null)}></div>
          <div className="relative bg-[#0a0f1a] w-full h-full md:h-[85vh] md:max-w-6xl md:rounded-[2rem] border-t md:border border-white/10 shadow-[0_0_80px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-300">
            <div className="relative z-10 p-4 md:p-6 md:px-10 border-b border-white/5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white/5 backdrop-blur-md">
              <div className="flex items-center gap-3 md:gap-4 overflow-hidden w-full">
                <div className="p-2 md:p-3 bg-gradient-to-br from-orange-500/20 to-amber-500/5 rounded-2xl border border-orange-500/20 shadow-[0_0_15px_rgba(245,158,11,0.2)] flex-none">
                  <Activity className="text-orange-400 w-5 h-5 md:w-7 md:h-7" />
                </div>
                <div className="overflow-hidden flex-1">
                  <h3 className="text-sm md:text-2xl lg:text-3xl font-bold tracking-tight text-white/90 truncate pr-4 leading-tight">{selectedEquipment.equipo}</h3>
                  <p className="text-white/40 text-[9px] md:text-sm mt-0.5 md:mt-1 font-light tracking-wide flex items-center gap-2 truncate">
                    <span className="text-orange-500/80 font-bold">ACTIVO:</span> {selectedEquipment.id_unico}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0 w-full sm:w-auto justify-end">
                <button onClick={() => { setEditEqData(selectedEquipment); setIsEditModalOpen(true); }} className="flex-1 sm:flex-none p-2 md:px-4 md:py-2.5 bg-gradient-to-r from-indigo-500 to-indigo-600 text-white rounded-xl text-xs md:text-sm font-semibold hover:scale-105 transition-all flex items-center justify-center gap-1.5 shadow-md">
                  <Edit size={16} /> <span className="hidden sm:inline">Editar</span>
                </button>
                <button onClick={() => handleDownloadPDF(selectedEquipment)} title="Descargar Hoja de Vida oficial en PDF (Versión 5.0)" className="flex-1 sm:flex-none p-2 md:px-4 md:py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-xl text-xs md:text-sm font-semibold hover:scale-105 transition-all flex items-center justify-center gap-1.5 shadow-md shadow-orange-500/20">
                  <Download size={16} /> <span>PDF v5.0</span>
                </button>
                <button onClick={() => handleDownloadExcel(selectedEquipment)} title="Descargar Hoja de Vida oficial en Excel (Versión 5.0)" className="flex-1 sm:flex-none p-2 md:px-4 md:py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-xl text-xs md:text-sm font-semibold hover:scale-105 transition-all flex items-center justify-center gap-1.5 shadow-md shadow-emerald-500/20">
                  <FileSpreadsheet size={16} /> <span>Excel v5.0</span>
                </button>
                <button onClick={() => setSelectedEquipment(null)} className="p-2 md:p-3 bg-white/5 hover:bg-white/10 text-white/70 hover:text-white rounded-xl transition-colors border border-white/5 flex-none">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="relative z-10 flex-1 overflow-y-auto p-4 md:p-6 lg:p-10 custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 lg:gap-8">
                {/* Visual Identity / Image Placeholder */}
                <div className="space-y-4 md:space-y-6">
                   <div 
                    className="bg-white/5 border border-white/5 rounded-3xl h-full min-h-[350px] flex flex-col items-center relative overflow-hidden group hover:border-orange-500/40 transition-all duration-300 shadow-xl"
                   >
                      <input 
                        id="file-input-id"
                        type="file" 
                        className="hidden" 
                        accept="image/*" 
                        onChange={handleImageUpload}
                      />
                      <div className="absolute inset-0 bg-gradient-to-br from-orange-500/10 to-transparent pointer-events-none"></div>
                      
                      {selectedEquipment.foto_url ? (
                        <div className="w-full h-[300px] p-4 relative flex items-center justify-center">
                          <img 
                            src={selectedEquipment.foto_url} 
                            alt={selectedEquipment.equipo} 
                            className="max-w-full max-h-full object-contain drop-shadow-[0_0_20px_rgba(0,0,0,0.4)]" 
                          />
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col items-center justify-center">
                          <div className="w-24 h-24 rounded-full bg-black/40 border border-white/10 flex items-center justify-center mb-4 text-white/20 group-hover:scale-110 group-hover:text-orange-400 transition-all duration-500 shadow-[0_0_20px_rgba(0,0,0,0.4)]">
                            <Activity size={40} />
                          </div>
                          <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest text-center group-hover:text-white transition-colors">Sin Imagen BioMed</p>
                        </div>
                      )}

                      {/* Footer de la tarjeta con el botón */}
                      <div className="mt-auto w-full p-4 bg-black/40 backdrop-blur-md border-t border-white/5 flex flex-col items-center gap-2">
                        {selectedEquipment.foto_url && (
                           <p className="text-white/40 text-[10px] uppercase font-bold tracking-widest text-center">Imagen de Equipo</p>
                        )}
                        <button 
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            document.getElementById('file-input-id')?.click();
                          }}
                          className="w-full max-w-[150px] py-2 bg-white/10 hover:bg-orange-500 border border-white/10 rounded-xl text-[9px] text-white uppercase font-bold tracking-wider transition-all"
                        >
                          {selectedEquipment.foto_url ? 'Cambiar Foto' : 'Cargar Foto'}
                        </button>
                      </div>
                   </div>
                </div>

                {/* Info Básica */}
                <div className="space-y-4 md:space-y-6">
                   <div className="bg-white/5 border border-white/5 rounded-3xl p-4 md:p-5 lg:p-6 h-full flex flex-col">
                      <h4 className="text-xs uppercase tracking-widest text-white/40 mb-5 pb-3 border-b border-white/10 font-bold">Identificación Técnica</h4>
                      <div className="space-y-4 flex-1">
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider mb-1">Marca</p>
                          <p className="text-white font-medium text-lg leading-tight">{selectedEquipment.marca || 'N/A'}</p>
                        </div>
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider mb-1">Modelo</p>
                          <p className="text-white font-medium text-lg leading-tight">{selectedEquipment.modelo || 'N/A'}</p>
                        </div>
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider mb-1">Serial</p>
                          <p className="text-orange-300 font-mono text-lg leading-tight">{selectedEquipment.numero_serie || 'N/A'}</p>
                        </div>
                      </div>
                   </div>
                </div>

                {/* Localización y Riesgo */}
                <div className="space-y-4 md:space-y-6">
                   <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-3xl p-4 md:p-5 lg:p-6 h-full flex flex-col">
                      <h4 className="text-indigo-400 text-xs tracking-widest uppercase mb-5 pb-3 border-b border-white/5 font-bold">Ubicación y Riesgo</h4>
                      <div className="space-y-4 flex-1">
                         <div className="bg-black/30 p-3.5 rounded-2xl border border-indigo-500/10 flex flex-col items-start gap-1">
                           <p className="text-indigo-300/50 text-[10px] uppercase font-bold tracking-wider">SERVICIO</p>
                           <p className="text-white text-base font-medium leading-relaxed">{selectedEquipment.servicio || 'N/A'}</p>
                         </div>
                         <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5 flex flex-col items-start gap-1">
                           <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider">UBICACIÓN</p>
                           <p className="text-white text-base font-medium leading-relaxed">{selectedEquipment.ubicacion || 'N/A'}</p>
                         </div>
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider mb-1">Clase de Riesgo</p>
                          <p className={`${getRiskStyle(selectedEquipment.riesgo)} text-lg uppercase font-bold`}>{selectedEquipment.riesgo || 'N/A'}</p>
                        </div>
                      </div>
                   </div>
                </div>

                {/* Calibración y Gestión */}
                <div className="space-y-4 md:space-y-6">
                   <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-3xl p-4 md:p-5 lg:p-6 h-full flex flex-col">
                      <h4 className="text-emerald-400 text-xs tracking-widest uppercase mb-5 pb-3 border-b border-white/5 font-bold">Gestión HUSJ</h4>
                      <div className="space-y-4 flex-1">
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5 flex flex-col items-start gap-1">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider">Frecuencia Mtto.</p>
                          <p className="text-white text-base font-medium leading-tight">{selectedEquipment.frecuencia_mantenimiento || 'Semestral'}</p>
                        </div>
                        <div className="bg-emerald-400/5 p-3.5 rounded-2xl border border-emerald-500/20 shadow-[inset_0_0_20px_rgba(52,211,153,0.05)]">
                          <p className="text-emerald-300/40 text-[10px] uppercase font-bold tracking-wider mb-1">Última Calibración</p>
                          <p className="text-emerald-400 font-mono text-base font-bold leading-tight">{formatDate(selectedEquipment.fecha_calibracion)}</p>
                        </div>
                        <div className="bg-rose-400/5 p-3.5 rounded-2xl border border-rose-500/20 shadow-[inset_0_0_20px_rgba(244,63,94,0.05)]">
                          <p className="text-rose-300/40 text-[10px] uppercase font-bold tracking-wider mb-1">Vcto. Calibración</p>
                          <p className="text-rose-400 font-mono text-lg font-bold leading-tight">{formatDate(selectedEquipment.fecha_vencimiento_calibracion)}</p>
                        </div>
                        <div className="bg-black/30 p-3.5 rounded-2xl border border-white/5">
                          <p className="text-white/30 text-[10px] uppercase font-bold tracking-wider mb-1">Garantía</p>
                          <p className="text-white text-base font-light leading-tight">{selectedEquipment.garantia || 'Expirada'}</p>
                        </div>
                        {selectedEquipment.certificado_url && (
                           <div className="bg-blue-500/10 p-3.5 rounded-2xl border border-blue-500/20 shadow-[inset_0_0_20px_rgba(59,130,246,0.05)] flex items-center justify-center">
                             <a 
                               href={selectedEquipment.certificado_url} 
                               target="_blank" 
                               rel="noopener noreferrer" 
                               className="flex w-full items-center justify-center gap-2 text-blue-400 hover:text-white hover:bg-blue-500/20 transition-all rounded-xl py-2 font-bold text-xs uppercase tracking-wider"
                             >
                                <FileText size={16} /> Ver Certificado PDF
                             </a>
                           </div>
                        )}
                      </div>
                   </div>
                </div>

                 {/* Datos de Adquisición y Proveedor */}
                {selectedEquipment && (() => {
                  const enrichedSpecs = getEnrichedEquipmentSpecs(selectedEquipment);
                  if (!enrichedSpecs) return null;
                  return (
                    <div className="col-span-1 sm:col-span-2 lg:col-span-4 mt-2">
                      <div className="bg-gradient-to-r from-amber-500/5 to-orange-500/5 border border-amber-500/20 rounded-3xl p-5 md:p-6 backdrop-blur-xl">
                        <h4 className="text-amber-400 text-xs tracking-widest uppercase mb-4 pb-2 border-b border-white/5 font-bold flex items-center justify-between">
                          <span>Adquisición & Proveedor Institucional</span>
                          <span className="text-[10px] px-3 py-1 bg-amber-500/10 border border-amber-500/20 rounded-full font-bold text-amber-300">
                            {enrichedSpecs.FormaAdquisicion || 'COMODATO'}
                          </span>
                        </h4>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Proveedor</p>
                            <p className="text-white font-semibold text-xs md:text-sm truncate" title={enrichedSpecs.Proveedor}>{enrichedSpecs.Proveedor || 'N/A'}</p>
                          </div>
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Forma Adquisición</p>
                            <p className="text-amber-300 font-semibold text-xs md:text-sm">{enrichedSpecs.FormaAdquisicion || 'N/A'}</p>
                          </div>
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Fecha Compra</p>
                            <p className="text-white font-medium text-xs md:text-sm">{enrichedSpecs.FechaCompra || 'N/A'}</p>
                          </div>
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Instalación</p>
                            <p className="text-emerald-400 font-medium text-xs md:text-sm">{enrichedSpecs.FechaInstalacion || 'N/A'}</p>
                          </div>
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Dirección / Ciudad</p>
                            <p className="text-white font-medium text-xs md:text-sm truncate" title={`${enrichedSpecs.Direccion} - ${enrichedSpecs.Ciudad}`}>{enrichedSpecs.Direccion ? `${enrichedSpecs.Direccion}, ${enrichedSpecs.Ciudad}` : 'N/A'}</p>
                          </div>
                          <div className="bg-black/30 p-3 rounded-2xl border border-white/5">
                            <p className="text-white/30 text-[9px] uppercase font-bold tracking-wider mb-1">Teléfono</p>
                            <p className="text-white font-mono text-xs md:text-sm">{enrichedSpecs.Telefono || 'N/A'}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* HISTORIAL DE MANTENIMIENTO - FULL WIDTH SECTION */}
                <div className="col-span-1 sm:col-span-2 lg:col-span-4 mt-4">
                  <div className="bg-white/[0.02] border border-white/5 rounded-[2.5rem] p-6 md:p-8 lg:p-10 backdrop-blur-xl">
                    <header className="flex justify-between items-center mb-8 border-b border-white/5 pb-4">
                      <div>
                        <h4 className="text-lg md:text-xl font-bold text-white tracking-tight flex items-center gap-3">
                          <Calendar className="text-violet-400" size={24} /> Historial de Actividades Técnicas
                        </h4>
                        <p className="text-white/30 text-[10px] uppercase font-black tracking-widest mt-1">Bitácora de vida del activo en tiempo real</p>
                      </div>
                      <span className="px-5 py-2 rounded-full bg-violet-600/10 border border-violet-500/20 text-violet-300 text-[10px] font-black uppercase tracking-widest">
                        {equipmentHistory.length} Registros
                      </span>
                    </header>

                    {loadingHistory ? (
                      <div className="flex justify-center p-12">
                        <Loader2 className="w-8 h-8 text-orange-400 animate-spin" />
                      </div>
                    ) : equipmentHistory.length > 0 ? (
                      <div className="space-y-4">
                        {equipmentHistory.map((item, idx) => (
                          <div 
                            key={`${item.table}-${item.id}-${idx}`} 
                            className="bg-white/[0.02] hover:bg-white/[0.05] border border-white/5 p-6 rounded-[2rem] transition-all group flex flex-col md:flex-row justify-between items-start md:items-center gap-6"
                          >
                            <div className="flex-1 space-y-3">
                              <div className="flex flex-wrap items-center gap-3">
                                <span className={`px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase ${
                                  item.type === 'CORRECTIVO' ? 'bg-fuchsia-500/20 text-fuchsia-400' : 'bg-emerald-500/20 text-emerald-400'
                                }`}>
                                  {item.type}
                                </span>
                                <span className="text-violet-400 font-mono text-xs font-bold">
                                  #{item.report_id || '---'}
                                </span>
                                <span className="text-white/20 text-xs font-medium">•</span>
                                <span className="text-white/40 text-[10px] font-bold uppercase tracking-wider">
                                  {(() => {
                                    if (!item.date) return '---';
                                    const d = new Date(item.date);
                                    d.setMinutes(d.getMinutes() + d.getTimezoneOffset());
                                    const day = String(d.getDate()).padStart(2, '0');
                                    const month = String(d.getMonth() + 1).padStart(2, '0');
                                    const year = d.getFullYear();
                                    return `${day}/${month}/${year}`;
                                  })()}
                                </span>
                              </div>
                              
                              <h4 className="text-white/90 text-sm font-medium leading-relaxed uppercase tracking-tight">
                                {item.action}
                              </h4>
                              
                              <div className="flex items-center gap-2 pt-1">
                                <p className="text-white/20 text-[9px] font-black uppercase tracking-[0.2em] italic">
                                  Ejecutado por: <span className="text-white/60 not-italic">
                                    {item.technician?.split('@')[0].replace(/\./g, ' ').toUpperCase() || 'SISTEMA'}
                                  </span>
                                </p>
                              </div>
                            </div>
                            
                            {/* ACCIONES DE HISTORIAL: PDF, EDITAR, ELIMINAR */}
                            <div className="flex items-center gap-2">
                              {item.table === 'correctivos_husj' && (
                                <button
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    try {
                                      
                                      await generateCorrectivePDF(item.raw, selectedEquipment, user?.email || '');
                                    } catch (err: any) {
                                      console.error('Error generando PDF:', err);
                                      alert('Error al generar PDF: ' + (err.message || 'Error desconocido'));
                                    }
                                  }}
                                  className="w-12 h-12 flex items-center justify-center bg-violet-500/10 hover:bg-violet-500 text-violet-400 hover:text-white rounded-2xl border border-violet-500/20 transition-all active:scale-90"
                                  title="Descargar PDF FR134"
                                >
                                  <FileCheck size={20} />
                                </button>
                              )}
                              <button
                                onClick={(e) => { e.stopPropagation(); setSelectedHistoryItem(item); setIsHistoryReportOpen(true); }}
                                className="w-12 h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 text-white/40 hover:text-white rounded-2xl border border-white/10 transition-all active:scale-90"
                                title="Editar reporte detallado"
                              >
                                <FileText size={20} />
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleDeleteActivity(item); }}
                                className="w-12 h-12 flex items-center justify-center bg-rose-500/10 hover:bg-rose-500 text-rose-500/60 hover:text-white rounded-2xl border border-rose-500/20 transition-all active:scale-90"
                                title="Eliminar reporte"
                              >
                                <X size={20} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-20 text-center rounded-[2rem] border border-dashed border-white/10">
                        <Activity size={40} className="text-white/10 mx-auto mb-4" />
                        <p className="text-white/30 italic font-light">Este equipo aún no registra intervenciones en el servidor.</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detallado de Reporte (Historial) */}
      {isHistoryReportOpen && selectedHistoryItem && (
        <HistoryReportEditor 
          item={selectedHistoryItem}
          equipment={selectedEquipment}
          onClose={() => setIsHistoryReportOpen(false)}
          onUpdate={() => fetchEquipmentHistory(selectedEquipment.id, selectedEquipment.id_unico)}
        />
      )}

      {/* Modal Editar Registro de Historial (Log) - Mantenido para ediciones rápidas */}
      {isEditLogModalOpen && editLogData && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="absolute inset-0 bg-black/80" onClick={() => setIsEditLogModalOpen(false)}></div>
          <div className="relative w-full max-w-lg bg-[#0c111d] border border-white/10 rounded-[2.5rem] p-8 shadow-3xl">
             <header className="mb-8">
               <h3 className="text-2xl font-black text-white tracking-tight uppercase">Editar Registro Técnico</h3>
               <p className="text-violet-400 text-[10px] font-bold tracking-[0.3em] mt-1 italic">#{editLogData.report_id} • {editLogData.type}</p>
             </header>
             <div className="space-y-6">
                <div>
                   <label className="text-[10px] font-black text-white/20 uppercase tracking-widest mb-2 block">Fecha de Intervención</label>
                   <input 
                      type="date" 
                      value={editLogData.date?.split('T')[0]} 
                      onChange={e => setEditLogData({...editLogData, date: e.target.value})} 
                      className="w-full bg-black/40 border border-white/10 rounded-2xl px-5 py-4 text-white focus:border-violet-500 outline-none transition-all" 
                   />
                </div>
                <div>
                   <label className="text-[10px] font-black text-white/20 uppercase tracking-widest mb-2 block">Descripción de la Actividad</label>
                   <textarea 
                      value={editLogData.action} 
                      onChange={e => setEditLogData({...editLogData, action: e.target.value.toUpperCase()})}
                      className="w-full bg-black/40 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm focus:border-violet-500 h-32 outline-none transition-all resize-none font-light leading-relaxed uppercase" 
                      placeholder="..."
                   />
                </div>
             </div>
             <div className="mt-10 flex gap-4">
                <button onClick={() => setIsEditLogModalOpen(false)} className="flex-1 py-4 text-white/40 font-bold uppercase tracking-widest text-[10px] hover:text-white transition-colors">Cancelar</button>
                <button onClick={handleUpdateLog} className="flex-1 py-4 bg-violet-600 text-white font-black uppercase tracking-widest text-[10px] rounded-2xl shadow-xl shadow-violet-600/20 active:scale-95 transition-all">Sincronizar Cambios</button>
             </div>
          </div>
        </div>
      )}

      {/* Modal Agregar (Supabase Insert) */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setIsAddModalOpen(false)}></div>
          <div className="relative w-full max-w-lg bg-[#0a0f1a] border border-white/10 rounded-[2rem] p-4 md:p-6 lg:p-8 shadow-2xl">
             <h3 className="text-lg md:text-xl lg:text-2xl font-bold text-white mb-4 md:mb-6">Nuevo Registro BioMed</h3>
             <div className="space-y-4">
                <div className="group">
                   <label className="text-xs font-bold text-white/30 uppercase tracking-widest mb-1.5 block">Equipo *</label>
                   <input type="text" value={newEqData.equipo} onChange={e => setNewEqData({...newEqData, equipo: e.target.value.toUpperCase()})} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-orange-500 transition-all uppercase" placeholder="DEFIBRILLADOR..." />
                </div>
                <div className="grid grid-cols-2 gap-4">
                   <div>
                      <label className="text-xs font-bold text-white/30 uppercase tracking-widest mb-1.5 block">ID Único (Placa) *</label>
                      <input type="text" value={newEqData.id_unico} onChange={e => setNewEqData({...newEqData, id_unico: e.target.value})} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-orange-200 focus:border-orange-500 transition-all font-mono" placeholder="1042..." />
                   </div>
                   <div>
                      <label className="text-xs font-bold text-white/30 uppercase tracking-widest mb-1.5 block">Servicio</label>
                      <input type="text" value={newEqData.servicio} onChange={e => setNewEqData({...newEqData, servicio: e.target.value.toUpperCase()})} className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:border-orange-500 transition-all uppercase" placeholder="URGENCIAS..." />
                   </div>
                </div>
             </div>
             <div className="mt-8 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row gap-2">
                   <button 
                     type="button" 
                     onClick={() => handleAddNewEq('pdf')} 
                     className="flex-1 py-2.5 px-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white font-bold rounded-xl shadow-lg shadow-orange-500/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-1.5 text-xs"
                   >
                     <Download size={15} /> Registrar y Crear PDF v5.0
                   </button>
                   <button 
                     type="button" 
                     onClick={() => handleAddNewEq('excel')} 
                     className="flex-1 py-2.5 px-3 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-1.5 text-xs"
                   >
                     <FileSpreadsheet size={15} /> Registrar y Crear Excel v5.0
                   </button>
                </div>
                <div className="flex gap-3">
                   <button onClick={() => setIsAddModalOpen(false)} className="flex-1 py-2.5 text-white/40 font-medium hover:text-white transition-colors text-xs">Cancelar</button>
                   <button onClick={() => handleAddNewEq()} className="flex-1 py-2.5 bg-white/10 hover:bg-white/20 text-white font-semibold rounded-xl border border-white/10 active:scale-95 transition-all text-xs">Solo Registrar</button>
                </div>
             </div>
          </div>
        </div>
      )}

      {/* Modal Editar (Supabase Update) */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-xl" onClick={() => setIsEditModalOpen(false)}></div>
          <div className="relative bg-[#0a0f1a] w-full max-w-5xl h-[80vh] rounded-[2rem] border border-white/10 shadow-2xl flex flex-col overflow-hidden">
            <div className="p-4 md:p-6 lg:p-8 border-b border-white/5 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white/5 backdrop-blur-md">
               <div>
                  <h3 className="text-lg md:text-xl lg:text-2xl font-bold text-white">Editor Global de Ficha</h3>
                  <p className="text-white/40 text-sm mt-1">Modificando registro centralizado: <span className="text-indigo-300 font-mono">{editEqData.id_unico}</span></p>
               </div>
               <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <button 
                    onClick={() => handleDownloadPDF(editEqData)} 
                    title="Generar Hoja de Vida oficial en PDF (v5.0)" 
                    className="px-3 md:px-4 py-2 bg-gradient-to-r from-orange-500/20 to-amber-500/20 hover:from-orange-500/30 hover:to-amber-500/30 border border-orange-500/30 text-orange-300 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm"
                  >
                     <Download size={15} /> PDF v5.0
                  </button>
                  <button 
                    onClick={() => handleDownloadExcel(editEqData)} 
                    title="Generar Hoja de Vida oficial en Excel (v5.0)" 
                    className="px-3 md:px-4 py-2 bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 border border-emerald-500/30 text-emerald-300 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm"
                  >
                     <FileSpreadsheet size={15} /> Excel v5.0
                  </button>
                  <button onClick={() => setIsEditModalOpen(false)} className="px-3 py-2 text-white/40 hover:text-white transition-colors font-medium text-xs">Cancelar</button>
                  <button onClick={handleSaveEditEq} className="px-5 py-2 bg-emerald-500 hover:bg-emerald-400 text-white font-bold rounded-xl shadow-lg shadow-emerald-500/20 hover:scale-105 transition-all flex items-center gap-2 text-xs">
                     <Save size={16} /> Guardar Cambios
                  </button>
               </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 custom-scrollbar relative z-10">
               <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8">
                  {Object.keys(editEqData).filter(k => k !== 'id' && k !== 'created_at').map((key) => {
                    const isDateField = key === 'fecha_calibracion' || key === 'fecha_vencimiento_calibracion';
                    
                    return (
                    <div key={key} className="space-y-2">
                       <label className="text-[10px] font-bold text-white/30 uppercase tracking-[0.2em] block ml-1">
                         {key.replace(/_/g,' ')}
                       </label>
                       {isDateField ? (
                         <input 
                           type="date" 
                           value={formatDateForInput(editEqData[key])} 
                           onChange={e => {
                             const selectedDate = e.target.value;
                             let newEqData = { ...editEqData, [key]: selectedDate };
                             
                             if (key === 'fecha_calibracion' && selectedDate) {
                               const parts = selectedDate.split('-');
                               if (parts.length === 3) {
                                  const nextYear = parseInt(parts[0]) + 1;
                                  newEqData.fecha_vencimiento_calibracion = `${nextYear}-${parts[1]}-${parts[2]}`;
                               }
                             }
                             setEditEqData(newEqData);
                           }} 
                           className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm focus:border-indigo-500/50 focus:bg-white/[0.07] outline-none transition-all placeholder:text-white/10"
                         />
                       ) : (
                         <input 
                            type="text" 
                            value={editEqData[key] || ''} 
                            onChange={e => setEditEqData({...editEqData, [key]: e.target.value.toUpperCase()})} 
                            className="w-full bg-white/5 border border-white/10 rounded-2xl px-5 py-4 text-white text-sm focus:border-indigo-500/50 focus:bg-white/[0.07] outline-none transition-all placeholder:text-white/10"
                            placeholder="..."
                         />
                       )}
                    </div>
                  )})}
               </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
