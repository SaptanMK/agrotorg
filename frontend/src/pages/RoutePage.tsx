import { Navigate, useSearchParams } from 'react-router'
import { usePlatform } from '../features/platform/Platform'

export default function RoutePage() {
  const [params] = useSearchParams()
  const { publishedListings } = usePlatform()
  const listing = publishedListings.find((item) => item.id === params.get('listing'))
  return <Navigate replace to={listing ? '/listings/' + listing.id : '/catalog?view=map'} />
}
