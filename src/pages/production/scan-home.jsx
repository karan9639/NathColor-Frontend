// "Scan a lot": opens the station this person used last in this browser, otherwise the first one the account records at.
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { SCAN_STATIONS, lastStation, stationPath, stationsOf } from '@/constants/production-stages';

export default function ScanHome() {
  const { user } = useAuth(), { search, state } = useLocation(), mine = stationsOf(user), list = mine.length ? mine : SCAN_STATIONS;
  return <Navigate replace state={state} to={stationPath(list.find(station => station.slug === lastStation()) || list[0]) + search}/>;
}
